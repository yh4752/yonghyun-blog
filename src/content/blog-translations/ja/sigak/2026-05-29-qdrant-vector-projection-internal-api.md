---
title: Qdrantのベクトル検索を内部APIから始めた理由
date: 2026-05-29
type: deep-dive
project: sigak
tags:
  - Search
  - Qdrant
  - Vector Search
  - RAG
summary: Qdrant article vector projection を PostgreSQL source of truth
  で再生し、公開検索に直接付属する前に内部 API と metrics で検証された理由を説明します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-29-qdrant-vector-projection-internal-api.md
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-05-30-dev-log
translationLocale: ja
translationSource: 5d66ea1d96b107c0bc2d6869476baedcb70f26009cf0a3ce965a0511d7a11ac9
translationAnchors:
  - qdrant-vector-search를-public-api-전에-internal-api로-만든-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 1-article을-embedding-input으로-변환
  - 2-projection-rebuild
  - 3-qdrant-collection과-payload
  - 4-internal-vector-search와-metrics
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# Qdrant Vector Search は、Public API の前に Internal API で作成された理由

> 一行概要:SigakはQdrant vector search を public article search に直接接続していません. まず PostgreSQL で Qdrant projection を再生し、内部 vector search API で embedding、Qdrant search、article reload、 latency を検証しました。

## 背景と問題

Vector search はポートフォリオで魅力的な機能ですが、Qdrant が付いているという事実はセマンティック検索の品質を生み出すものではありません。

Qdrant を公共 API に直接接続すると、同時に多くの決定を下す必要があります。

- どの記事フィールドを embedding input で入力しますか?
- では、どのようなモデルとプロバイダーが使われるのでしょうか。
- ヴェクトルサイズが変われば、コレクションをどのように再構築しますか?
- Qdrant スコアを公開回答に暴露する?
- STALE VECTOR HITとは?
- キーワード検索とベクトル検索を組み合わせる方法は?

これらすべての問題を公共API内で同時に解決すると、失敗したときに原因を分離するのは難しいので、SigakはQdrantを最初に内部APIにした。

```txt
PostgreSQL API-ready articles
-> FastAPI embedding
-> Qdrant vector projection
-> internal vector search
-> PostgreSQL article reload
```

## 選択と決断

| 選択 | 利点 | 限界 |
| --- | --- | --- |
| Qdrant プロジェクション再構築 | 最小・安全 | 実際のVector検索結果が見えない |
| 内部ベクター検索を実施し、公共の接続を維持する | プロジェクション、検索、リロード、メトリックを検証できる | フロントエンドでは、まだ使用していません。 |
| Public article search に直接リンク | デモ効果 | ランキング、ファールバック、品質検証が一瞬に混ざる |

Internal API で vector search を最後まで実行した後、その結果を public hybrid search に引き出す方法です。

## 実現

### 1.記事を embedding input に変換する

`ArticleVectorTextBuilder`記事回答で意味検索に必要なフィールドのみを選択してテキストを作成します。

```txt
Title: ...
Summary: ...
Why it matters: ...
Category: ...
Topics: ...
Event type: ...
```

`url`, `publishedAt`, `importanceScore`, `relatedArticleIds`URL はセマンティックな騒音であり、時間/重量/関係情報がベクトルそのものよりもフィルタリング、ランキング調整、グラフプロジェクションで処理される方が良いのである。

### 2.プロジェクション再構築

`ArticleVectorProjectionRebuildService`API-ready 記事を読み、FastAPI embedding endpoint を呼び、Qdrant コレクションを再生します。

メタデータを強く調べます。

```txt
provider
modelName
dimension
vector size
```

Vector DB コレクションはサイズと距離メトリックに敏感であるため、モデルの変更は単なる payload の変更ではなく再色の基礎となります。

### Qdrant コレクションと payload

`QdrantArticleVectorProjectionIndexer`コレクションを削除して再生し、 article vector point を upsert します。

Payload では、記事ID と Debugging メタデータを残します。

```txt
articleId
title
source
topics
embeddingProvider
embeddingModelName
embeddingDimension
```

Qdrantの結果は記事IDとスコア候補としてのみ書かれ、最後の記事はPostgreSQLで再読されます。

### 内部ベクトル検索とメトリック

`POST /api/internal/vector-search/articles`Qdrant を検索して、PostgreSQL 記事回答を再編します。

答えとメトリックは次の時間を分ける。

- エラプス入り
- Qdrant 検索結果
- PostgreSQL 記事の積み重ね
- 完全解体

この分離は、Public API 接続の前線を確認するためのデバイスです。Local MVP では、絶対的な遅延数よりもどの限界が遅いかを見ることが重要です。

## トレードオフ

内部 API で最初に作成すると、ユーザー画面に直接表示されません. デモ効果は公共 API 接続よりも弱いです。

Vector プロジェクションが実際に作成されているか、 embedding モデル メタデータが一貫しているか、Qdrant の検索結果が PostgreSQL 記事のリロードと一致しているか、stale ヒットを排除する方法が公開 API 契約に衝撃せずに確認できる。

公共のハイブリッド検索は、内部ベクトル診断エンドポイントを直接呼び出すことなく、より低レベルのベクトル候補限界を再利用することができた。

## 検証

この記事の作成セッションでは、テストと煙チェックを再実行しませんでした。 `topic-queue.md`, `docs/DEMO_FLOW.md`関連する dev-log に記録された検証に基づいています。

| 検証 | 記録された結果 |
| --- | --- |
| `./gradlew test --tests 'com.sigak.search.vector.*'` | 通行 |
| `POST /api/internal/search-projections/article-vectors/rebuild` | ローカルデモ `indexedCount=6`, `embeddingProvider=local`, `embeddingDimension=384` |
| Qdrant コレクション | `points_count=6` |
| `POST /api/internal/vector-search/articles` とのこと `graph rag` | トップ結果記事 `4`スコア `0.4870288` |
| ヴェクトルタイムの煙 | 入り口 `19ms`・QDRANT `10ms`記事の充電 `14ms`総合 `45ms` |
| `GET /api/internal/search-metrics/article-vectors` | `totalSearchCount=1`, `averageTotalElapsedMs=45.0`, `lastSearch.resultCount=3` |

この数字は検索品質の主張ではなく、ワイリングと観測性の検証です 意味のある品質評価にはより多くのクエリーと関連性ラベルが必要です。

## わたしが理解したもの

Vector search では重要なのは「embedding を作成した」ではなく、どのようなテキストを embedding したか、どのようなモデルやサイズでコレクションを作成したか、検索結果をどのようなオリジナルデータに再確認するかが重要です。

Qdrant は記事回答の基準ではありません. Qdrant は、セマンティック候補者を迅速に検索するプロジェクションストアです. 最終回答を PostgreSQL で再読する構造のおかげで、ベクトルプロジェクションが stale になっても public article contract を維持できます。

## AIと検査の境界線

この記事は、設計文書、実施ファイル、dev-log、および topic queue で得た検証結果に基づいて作成され、現在の書き込みセッションでは、Qdrant rebuild または vector search smoke が再起動されていません。

## コードを再度見る

- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorTextBuilder.kt`
  - 記事フィールドでどのような情報を embedding input として使用するかを決定します。
- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorProjectionRebuildService.kt`
  - embedding metadata consistency と projection rebuild を調整します。
- `backend/src/main/kotlin/com/sigak/search/vector/QdrantArticleVectorProjectionIndexer.kt`
  - Qdrant collection recreate, upsert, search REST の呼び出しを担当します。
- `backend/src/main/kotlin/com/sigak/search/vector/ArticleVectorSearchService.kt`
  - internal vector search、PostgreSQL reload、timing response、metrics レコードを接続します。
- `docs/superpowers/specs/2026-05-29-qdrant-vector-search-design.md`
  - Public API 接続の理由と non-goals が整理されています。

## インタビュー質問

1. Qdrant を真実の源ではなくプロジェクションストアに置く理由は何ですか?
2. なぜVector Search が Public API に直接付属していないのか?
3. Embedding provider/model/dimension メタデータをプロジェクションに残す理由は何ですか?
4. Qdrant payload で記事回答を作らない理由は?
5. Stale Qdrant ヒットが発生したらどうすればよいですか?
6. `embeddingElapsedMs`, `qdrantElapsedMs`, `articleLoadElapsedMs`なぜ分離するのか?
7. Internal vector search の検索結果を品質主張として直接使用すると、なぜ危険なのか?
