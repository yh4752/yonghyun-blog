---
title: Elasticsearch検索にPostgreSQLフォールバックとメトリクスを追加した理由
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Search
  - Elasticsearch
  - Observability
  - Backend
summary: Public article search を Elasticsearch に接続すると、PostgreSQL fallback と
  internal metric を分離して、ユーザー回答の安定性と障害観測性を組み合わせたプロセスを整理します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-28-elasticsearch-fallback-metrics.md
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-05-30-dev-log
translationLocale: ja
translationSource: 777388c4aa271eaaa7648af528bd69fcd75499ab3022f396f7eb95ffe05a5acc
translationAnchors:
  - elasticsearch-검색에-postgresql-fallback과-metric을-붙인-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# Elasticsearch の検索に PostgreSQL Fallback と Metric を貼り付けた理由

> タイトル(英名):SIGAK `/api/articles?query=...`Elasticsearch keyword search に接続するにもかかわらず、Elasticsearch 障害時に PostgreSQL fallback を維持し、同時に fallback と latency を internal metric に残して障害を隠さないようにしました。

## 背景と問題

検索機能を Elasticsearch に追加すると、public API が改善されますが、検索インフラが増加すると失敗点も増加します。

```txt
Frontend
-> GET /api/articles?query=graph
-> Spring Boot
-> Elasticsearch keyword search
-> PostgreSQL article reload
```

問題は、Elasticsearch が常に生きているという保証はないということです。地元の Docker Compose では、コンテナが遅刻し、インデックスが再構築されていない状態かもしれません. MVP デモで Elasticsearch が下がると、公共記事検索が直ちに 500 に壊れる構造は良くありません。

それは静かにPostgreSQL fallback を使用すると、もう一つの問題が発生します. ユーザーは結果を見るが、開発者は Elasticsearch の障害を失う可能性があります. fallback はユーザーの体験を保存しますが、あまりにも静かであれば障害を隠します。

したがって、Sigakの検索スライスは2つの目標を結びつけました。

```txt
사용자 API: 가능한 한 article response를 유지한다.
Internal metric: 어떤 검색 경로가 사용됐는지 기록한다.
```

## 選択と決断

| 選択 | 利点 | 限界 |
| --- | --- | --- |
| Elasticsearch が失敗した場合 500 回復 | 障害は明らかに | MVPデモとユーザー体験が不安定 |
| 常にポストグラウンドを使います。 | 安定・シンプル | 検索プロジェクションの導入意味とメトリック学習が消える |
| Elasticsearch ファースト + PostgreSQL fallback + internal metric | ユーザーの反応と障害観測を共に保つ | Fallback/Metric の設定が必要です。 |

シガクは3番目の方法を選びました。

Elasticsearch はキーワード候補者を検索するために使用され、最終的な記事の回答は PostgreSQL で再読されます. Elasticsearch が失敗した場合、Fallback は PostgreSQL フィールドフィルタリングに表示されます. そして、Fallback 、結果数、検索時間は internal endpoint で確認されます。

## 実現

キーワード検索スライスの基本構造は以下のとおりです。

```txt
ArticleService
-> ArticleKeywordSearchService
-> ElasticsearchArticleKeywordSearchService
-> article IDs
-> PostgreSQL article reload
-> ArticleSearchMetricsRecorder
```

`ElasticsearchArticleKeywordSearchService`記事全体を含まない。 `_source=false`アイドルをもたらす。

```kotlin
"_source" to false
```

検索対象フィールドは、記事リーダーに意味のあるテキストセンターとして捉えられました。

```txt
title^3
summary^2
topics^2
primaryCategory
whyItMatters
```

このデザインのおかげで、Elasticsearch は「検索候補生成器」の役割を果たします. 最終的な記事回答は PostgreSQL の API-ready 記事を再読して作成します。

メトリックは公共の反応に混ざり合わなかった。 `/api/internal/search-metrics/articles`現在のハイブリッド検索に拡張した後、モード、候補数、スタイル候補数、失敗旗、 latency breakdown まで記録します。

```txt
Public API response: List<ArticleResponse>
Internal metrics: mode, fallback, candidate count, latency
```

ファールバック・スライス `fallback=false/true`それはハイブリッド検索から始まった。 `HYBRID`, `KEYWORD_ONLY`, `VECTOR_ONLY`, `POSTGRES_FALLBACK` モードに拡大。

## トレードオフ

Fallback はユーザー体験を安定させます Elasticsearch が下がっても検索リクエストは完全に失敗しませんし、少なくとも PostgreSQL フィールドフィルタリングで結果を返すことができます。

特にMVP以降のオペレーティング環境では、「ユーザーに結果が出た」と「検索インフラが正常だ」という意味で見てはいけません。

したがって、SigakはFallbackをPublic APIの安定性デバイスに置き、内部メトリックを障害観測デバイスに分けました。この分離は完全な生産観測性ではありませんでしたが、MVPで必要な最初の限界で十分でした。

## 検証

この記事の作成セッションでは、バックエンドテストやDocker smokeを再実行していません。 `topic-queue.md`記録された検証です。

| 検証 | 記録された結果 |
| --- | --- |
| `./gradlew test --tests com.sigak.search.service.ElasticsearchArticleKeywordSearchServiceTest --tests com.sigak.article.service.ArticleServiceTest` | 通行 |
| `./gradlew test --tests com.sigak.search.metrics.ArticleSearchMetricsRecorderTest --tests com.sigak.search.metrics.ArticleSearchMetricsControllerTest --tests com.sigak.article.service.ArticleServiceTest` | 通行 |
| `./gradlew test --tests com.sigak.article.controller.ArticleControllerTest` | 通行 |
| タバコの再構築プロジェクション | `indexedCount=5` |
| エラスティクス `_count` | `count=5` |
| `/api/articles?query=graph` | 記事 `4` バックエンドログから戻る `fallback=false` 確認 |
| Elasticsearch 停止後の同じ query | 記事 `4` バックエンドログから戻る `fallback=true` 確認 |
| `/api/internal/search-metrics/articles` | mode-aware メトリック `hybridSearchCount`, `postgresFallbackSearchCount`, `lastSearch.mode` 確認 |

ここで重要な点は、「fallback が存在する」ではなく、「fallback が実際に観測されている」ということです。

## わたしが理解したもの

Fallback は失敗を解消する機能ではなく、失敗がユーザーに与えるショックを減らす機能ですので、 fallback を入力すると必ず「障害があった」という事実を別の道で見ることができます。

Elasticsearch、Qdrant、FastAPI embedding server、Neo4jなどの外部限界が増えるほど、Public APIの安定性と内部観測性を分離する必要があります。

## AIと検査の境界線

この記事は、既存のファイルと `topic-queue.md`この記事の作成セッションでは検索 smoke を再回転しなかったので、検証結果は当時の開発セッションで得られた事実としてのみ表現されました。

## コードを再度見る

- `backend/src/main/kotlin/com/sigak/article/service/ArticleService.kt`
  - public search の結果を PostgreSQL 記事回答に再編し、メトリックを記録します。
- `backend/src/main/kotlin/com/sigak/search/service/ElasticsearchArticleKeywordSearchService.kt`
  - Elasticsearch では、記事 ID 候補者だけを輸入するキーワード検索の限界です。
- `backend/src/main/kotlin/com/sigak/search/metrics/ArticleSearchMetricsRecorder.kt`
  - 検索モード、ファルバック、ラテンシーの概要を in-memory に記録します。
- `backend/src/main/kotlin/com/sigak/search/metrics/ArticleSearchMetricsController.kt`
  - 内部メトリックエンドポイント(internal metric endpoint)
- `docs/API_SPEC.md`
  - 内部メトリック・コンタクト(Internal Metrics Contract)

## インタビュー質問

1. Elasticsearch がダウンロードしたときに PostgreSQL fallback を置いた理由は何ですか?
2. Fallback はユーザーエクスペリエンスを改善しますが、障害を隠す可能性がありますが、どのように補完しましたか?
3. なぜ Elasticsearch では、記事の全パイロードではなく、ID 候補者だけを輸入するのですか?
4. なぜPublic API Responseに検索スコアやラテンシーを入力しないのか?
5. Metric を in-memory で始める理由と制限は?
6. `fallback=true`次に、ハイブリッド検索 `POSTGRES_FALLBACK` ファッションとは何の関係があるのか。
7. Search/RAG システムでは、なぜ公共 API の安定性と内部観測性を分離する必要がありますか?
