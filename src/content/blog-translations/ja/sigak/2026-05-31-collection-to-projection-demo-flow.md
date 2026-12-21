---
title: 収集からハイブリッド検索までのデモを段階ごとに分けた理由
date: 2026-05-31
type: deep-dive
project: sigak
tags:
  - Search
  - Collection
  - Testing
  - Architecture
summary: 収集、失敗診断、Elasticsearch/Qdrant rebuild、public hybrid search
  を自動的に接続せず、ローカルデモステージに分離した理由を解決します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-collection-to-projection-demo-flow.md
relatedPosts:
  - sigak/2026-05-31-dev-log
  - sigak/2026-05-31-collection-failure-evidence
  - sigak/2026-05-29-qdrant-vector-projection-internal-api
translationLocale: ja
translationSource: 955eb074551322986d21f69083e24d7a7aa178b241d447fcb29e884abca1e15e
translationAnchors:
  - collection에서-hybrid-search까지-데모-흐름을-단계별로-분리한-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현된-데모-흐름
  - 1-선택-source-collection
  - 2-failure-diagnostics-조회
  - 3-elasticsearch-projection-rebuild
  - 4-qdrant-vector-projection-rebuild
  - 5-public-hybrid-search와-metrics
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-문서
  - 면접-질문
---

# なぜコレクションからハイブリッド検索までのデモストリームをステップ・ステップで分離したのか

> 一行概要:Sigakはコレクション以来、Elasticsearch/Qdrant rebuildを自動的に接続していませんでしたが、それぞれのステップをローカルデモフローに分け、PostgreSQL source of truth、 failure diagnostics、 projection rebuild、ハイブリッド検索モードをそれぞれ観察することができます。

## 背景と問題

ポートフォリオ MVP のデモストリームは単なる実行コマンドのセットではありません. レビュー者は「このシステムが実際に接続されているか?」を確認する再生可能な証拠です。

Sigakのバックエンドスライスは次の流れを示すべきだった。

```txt
selected source collection
-> PostgreSQL article persistence
-> collection failure diagnostics
-> Elasticsearch keyword projection rebuild
-> Qdrant vector projection rebuild
-> public hybrid search
-> search metrics inspection
```

最初に見ると、コレクションが終わった直後にプロジェクション再構築を自動的に実行し、その後検索まで一度に回転する方法は便利に見えるが、そうすればどのステップが成功し、どのステップが失敗したかを観察するのは難しい。

Sigakの基本原則は、PostgreSQL source of truthとrebuildable projection storeを分離することです。

## 選択と決断

| 選択 | 利点 | 限界 |
| --- | --- | --- |
| コレクション後プロジェクション再構築自動実行 | ユーザーは1回のみ実行します。 | コレクション、インデックス、ヴェクトルエンベディングの失敗が一流に混ざる |
| すべてのステップを完全に手動で分散させる | 各エンドポイントが独立 | 審査員がどのような順序で見るべきかを知るのは難しい。 |
| 現地デモフローでステップを分離する | それぞれの成功信号を観察し、全流を再現します。 | 実行段階は長い。 |

シガクは3番目を選んだ。 `docs/DEMO_FLOW.md`コマンドの順序、予想信号、実際の観測値を韓国文書に残した。

## デモの流れ

### 1.ソースコレクションの選択

第一段階 `github-blog` コレクション・ランをコントロールする。

```http
POST /api/internal/collections/runs
```

観察された信号 `COMPLETED`, `publishedArticleCount`, `skippedArticleCount`, `failedArticleCount`, `runId`Duplicate 記事は失敗ではなく skipped で記録されます。

### 2.失敗診断の検査

収集結果が失敗した場合、次のエンドポイントで persisted failure event を表示します。

```http
GET /api/internal/collections/failure-events
```

成功またはダブルスキップのみで、 `returnedCount=0`実際のプロキシは、Bad Local Proxyを使用して実行できます。 `TRANSIENT_FETCH` 失敗のイベントを作り出した。

### エラスティクセアのプロジェクション再構築

コレクションは PostgreSQL の真実の源を変更します. Elasticsearch は自動的に変更されません. したがって次のステップで明示的に再構築されます。

```http
POST /api/internal/search-projections/articles/rebuild
```

エラスティクス `_count`再構築 `indexedCount`正しいか確認する。

### Qdrant ベクトルプロジェクション再構築

Qdrant は PostgreSQL 記事から再生します。

```http
POST /api/internal/search-projections/article-vectors/rebuild
```

ここで `indexedCount`, `embeddingProvider`, `embeddingDimension`・QDRANT `points_count`主な信号です。

### 5. 公共ハイブリッド検索とメトリック

最後にPublic APIを呼び出す。

```http
GET /api/articles?query=graph
GET /api/internal/search-metrics/articles
```

Public response は projection payload ではなく article response です。 `HYBRID` モード、キーワード/ヴェクター候補数、スタイル候補数を確認します。

## トレードオフ

デモコマンドは長く、実行者はそれぞれのステップに従う必要があります。

コレクションが成功したか、失敗の証拠が残っているか、Elasticsearch rebuildがどれだけ色を塗ったか、Qdrant vector dimension が何であるか、public search が実際にハイブリッドモードであるかをそれぞれ確認できます。

特にMVPでは、この分離が重要です. いまだにNeo4jプロジェクション、より大きなベンチマーク、生産観測性はミワンです. そうすれば現在接続されているスライスも正確に観測できるはずです。

## 検証

この記事の作成セッションでは、ローカルデモを再実行しなかった。 `docs/DEMO_FLOW.md`, `topic-queue.md`dev-log に記録された 2026-05-31 の観測値です。

| ステップ | 記録された結果 |
| --- | --- |
| インフラスタート | PostgreSQL、Elasticsearch、Qdrant、AIサーバーの4つのサービス `healthy` |
| コレクション Run | `COMPLETED`, `publishedArticleCount=0`, `skippedArticleCount=1`, `skippedArticleIds=[6]` |
| 失敗診断 成功検索 | `returnedCount=0`, `events=[]` |
| 強制失敗の喫煙 | `failureKind=TRANSIENT_FETCH`, `retryable=true`, `failureEventId=1` |
| 失敗診断検索結果 | `returnedCount=1` |
| Elasticsearch 再構築 | `indexedCount=6`エラスティックサークル `_count=6` |
| Qdrant 再建 | `indexedCount=6`, `embeddingProvider=local`, `embeddingDimension=384`・QDRANT `points_count=6` |
| 公共ハイブリッド検索 | `query=graph`最初の結果記事 `4`メトリック `mode=HYBRID`, `keywordCandidateCount=1`, `vectorCandidateCount=6`, `staleCandidateCount=0` |
| 内部探査 | `graph rag` トップ結果記事 `4`総合 `45ms` |
| フロントエンド/APIチェック | `npm test`, `npm run lint`, `npm run build`・HTMLフェッチャー `GET /api/articles/4` 通行 |

Neo4j グラフプロジェクションはまだデモストリームに含まれていませんし、in-app ブラウザスクリーンショットベースのスクリーン検証は local URL セキュリティポリシーによってブロックされ、実行されていません。

## わたしが理解したもの

良いデモは、すべてを自動的に隠すのではなく、重要な限界を見ることができるようにすることです。

PostgreSQL がオリジナルであり Elasticsearch/Qdrant がプロジェクションである場合、デモストリームも「オリジナルに書き込む」と「プロジェクション再生性」を別のステップで示す必要があります。

## AIと検査の境界線

この記事は既存のデモフロー文書とトピッククイーに収益された観測値に基づいて作成され、この記事作成セッションではドッカーコンポーズデモやフロントエンドビルを再起動しませんでした。

## 再度見る文書

- `docs/DEMO_FLOW.md`
  - 現時点では、ローカルバックエンドスライスを再生する実行順序と観測値が含まれています。
- `docs/API_SPEC.md`
  - コレクション、診断、検索プロジェクション、ベクトル検索、メトリック API 契約を説明します。
- `docs/STATUS.md`
  - どのスライスが完了し、Neo4j/benchmarkの方向に何が残っているかを表示します。
- `docs/ROADMAP.md`
  - v0.1 では、デモフローがどの milestone に属するかを確認できます。

## インタビュー質問

1. なぜコレクション後のプロジェクション再構築が自動的に実行されなかったのか?
2. Source of truth と projection store の分離はデモデザインにどのような影響を与えましたか?
3. Local demo flow で count, mode, stale candidate count を残した理由は何ですか?
4. Failure Diagnostics Endpoint をデモフローに含む理由は何ですか?
5. Duplicate skip が失敗ではなく、有効な persistence シグナルである理由は何ですか?
6. なぜ、Public Hybrid Search がプロジェクション・パイロードではなく記事回答を返す必要があるのか?
7. 現在のデモフローでは、何が未確認または未現象に残っているのか?
