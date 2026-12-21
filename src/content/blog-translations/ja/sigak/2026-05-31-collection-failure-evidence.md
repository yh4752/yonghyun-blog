---
title: 収集の失敗を実行履歴ではなくイベントに記録する理由
date: 2026-05-31
type: deep-dive
project: sigak
tags:
  - Backend
  - Collection
  - Observability
  - Spring Boot
summary: コレクションの失敗を完全な run history または自動 retry queue で育てず、デバッグに必要な failure event
  だけが PostgreSQL に残した理由を解決します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-collection-failure-evidence.md
relatedPosts:
  - sigak/2026-05-31-dev-log
  - sigak/2026-05-31-collection-to-projection-demo-flow
translationLocale: ja
translationSource: 1ac329441a36c840ff23aea3bccde78ee7f5ecf9e672395725f84aba0c58be5f
translationAnchors:
  - collection-실패를-run-history가-아니라-event로-남긴-이유
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 1-failure-event-table
  - 2-failure-kind와-retryable-hint
  - 3-read-only-diagnostics-endpoint
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - ai와-검토-경계
  - 다시-볼-코드
  - 면접-질문
---

# コレクションの失敗を Run Historyではなく Event に残した理由

> 一行概要:Sigakはコレクションランの全記録を保存せず、失敗イベントだけをPostgreSQLに残した。 リクエストが終わった後も失敗の根拠を調べることができたが、 scheduler、retry queue、run lifecycleまで引き寄せないようにMVP範囲の選択だった。

## 背景と問題

Selected-source コレクションは、単純な API 検索よりも多くの失敗点があります。

```txt
source fetch
-> parse
-> normalize
-> enrich
-> publish
```

最初はコレクション・ランの回答です。 `published`, `skipped`, `failed` count と failure summary を含むだけで十分だったようだが、回答に失敗の根拠があるなら、リクエストが終わった後に問題が発生する。その後、「なぜこのソースが失敗したのか」を確認するには、ログを追跡したり、同じ失敗を再構築したりする必要があります。

まさにそうだ。 `collection_runs` テーブル、状態前線、retry queue、 schedulerまで作成するとMVP範囲を超え、Sigakに今必要なのは完全なコレクションオペレーティングプラットフォームではなく、失敗を調査できる最小の証拠だった。

## 選択と決断

| 選択 | 利点 | 限界 |
| --- | --- | --- |
| 答えはSUMMERだけ。 | 最小の実施 | 要請終了後、失敗の根拠が消えた。 |
| 全 Run History を保存 | ライフサイクル分析の可能性 | 状態前、 retention、retry ポリシーまで設計する必要があります。 |
| 失敗のイベント | デバギングベースを残し、範囲を小さく保つ | 成功の実績分析は不可能です。 |

シガクは3番目を選んだ。

```txt
Collection run
-> runId 생성
-> source/article failure classification
-> collection_failure_events 저장
-> read-only internal diagnostics 조회
```

## 実現

### 1.失敗イベントテーブル

`V3__collection_failure_events.sql`失敗したイベントだけを保存するテーブルを追加します。

主なコラムは次の通りです。

- `run_id`同じ HTTP/CLI コレクションの実行からイベントを結びつける。
- `source_key`どのソースで失敗したかを示す。
- `stage`: `FETCH_SOURCE`, `PARSE_SOURCE`, `PUBLISH_ARTICLE`
- `failure_kind`安定した失敗の分類
- `retryable`復活が意味がある可能性があります。
- `fingerprint`繰り返し失敗を結びつけるキー
- article hint: article-level publish の失敗を調査するための補助情報

インデックスの目的を調べた。

```txt
(source_key, occurred_at desc)
(run_id)
(fingerprint, occurred_at desc)
(retryable, occurred_at desc)
```

### 2. Failure kind と retryable ヒント

`CollectionFailureClassifier`ステージと例外を小さな failure kind に分類する。

```txt
TRANSIENT_FETCH
SOURCE_FORMAT
INVALID_ARTICLE
PERSISTENCE
UNKNOWN
```

この中 `TRANSIENT_FETCH`基本的に何百 `retryable=true`timeout、connection failure、5xx、429などを再試してみると、改善する可能性のある失敗です。

逆に `SOURCE_FORMAT`, `INVALID_ARTICLE`, `PERSISTENCE`, `UNKNOWN`同じ入力を繰り返し実行すると、同じ失敗を隠すことができるので、まずソースフォーマット、記事データ、 persistence mapping を見る必要があります。

### 3. 読書単なる診断の最終点

Failure event を保存するたびに SQL を直接動かす必要がある場合、Local MVP オペレーティング エクスペリエンスが中断されますので、次の internal endpoint を追加しました。

```http
GET /api/internal/collections/failure-events
```

検査条件が小さい。

- `sourceId`
- `runId`
- `retryable`
- `limit`

このエンドポイントは read-only. retry 実行、削除、 acknowledge、 projection rebuild を行わないため、失敗を見る API と失敗を処理する行動を混ぜないようにします。

## トレードオフ

失敗の出来事を保存すると、失敗を調べることができる。 `runId`, `failureKind`, `retryable`, `fingerprint`記事ヒントが残っている場合は、「再起動の問題か、データを修正する問題か」を分けることができます。

しかし、全体の走行歴史はありません。成功走行の持続分布、ソースごとに長期の成功率、リトリーライフサイクルはまだ見ることができません. この制限は意図的です. v0.1 以前にはコレクションオペレーティングプラットフォームよりも検索/RAG 垂直スライスが重要です。

マニュアル・レトリー決断テーブルの代わりにマニュアル・レトリー決断テーブルを文書化しました。 `TRANSIENT_FETCH`再執行候補ですが、残りはまず調査しなければなりません.この程度は現在MVPの運用範囲に合致しています。

## 検証

この記事の作成セッションでは、バックエンドテストや runtime smoke を再実行しなかった。 `topic-queue.md`dev-log は、デモフローに記録された検証ベースです。

| 検証 | 記録された結果 |
| --- | --- |
| `./gradlew test --tests com.sigak.collection.service.CollectionFailureEventRecorderTest` | `BUILD SUCCESSFUL` |
| `./gradlew test --tests com.sigak.collection.service.CollectionFailureClassifierTest` | `BUILD SUCCESSFUL` |
| 失敗の証拠集中グループ | `BUILD SUCCESSFUL` |
| 診断コントローラー/リクエストサービステスト | `BUILD SUCCESSFUL` |
| `./gradlew test --rerun-tasks` | `BUILD SUCCESSFUL` |
| `./gradlew check` | `BUILD SUCCESSFUL` |
| 強制失敗の喫煙 | 悪地プロキシ `github-blog` コレクション実行後 `failureKind=TRANSIENT_FETCH`, `retryable=true`, `failureEventId=1` 確認 |
| 診断検索 | `returnedCount=1`イベント `id=1`, `sourceId=github-blog`, `stage=FETCH_SOURCE`, `failureKind=TRANSIENT_FETCH`, `retryable=true` |

文書検証も残した。 `docs/API_SPEC.md`, `docs/API_SPEC.ko.md`, `docs/DEMO_FLOW.md`, `docs/DEMO_FLOW.ko.md`マニュアル・レトリー・ソリューション・テーブルが追加されました。

## わたしが理解したもの

オペレーティングの改善は常に多くのテーブルや自動化を意味するものではなく、重要なことは今、問題に合った証拠を残すことです。

シガックの現在の問題は「すべてのコレクションランを分析し、自動的に再スタートする」ではなく、「失敗がリクエスト終了後に消える」だったので、実行歴史ではなく、失敗イベントが正しかった。

## AIと検査の境界線

この記事は、実施ファイル、デザイン文書、API spec、dev-logに記録された認証ベースに基づいて作成され、この記事の作成セッションでは、バックエンドテストまたは強制失敗煙を再実行しなかった。

## コードを再度見る

- `backend/src/main/resources/db/migration/V3__collection_failure_events.sql`
  - failure event ストレージ範囲と index デザインを表示します。
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureClassifier.kt`
  - ステージ/例外を failure kind と retryable hint に変更します。
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureEventRecorder.kt`
  - Persisted Failure 証拠と指紋を作成します。
- `backend/src/main/kotlin/com/sigak/collection/service/CollectionFailureEventQueryService.kt`
  - Internal Diagnostics Query の範囲と限界を担当する。
- `backend/src/main/kotlin/com/sigak/collection/controller/CollectionFailureEventController.kt`
  - 公開APIと分離された read-only diagnostics endpoint です。
- `docs/API_SPEC.md`
  - マニュアル・レトリー・ソリューション・テーブルと診断契約が整理されています。

## インタビュー質問

1. なぜ `collection_runs` テーブルじゃない。 `collection_failure_events`作ったの?
2. Failure event が回答の概要に過ぎない場合よりも、どのデバッグ価値があるのでしょうか。
3. `retryable=true`なぜ自動リトリーに接続しないのか?
4. `TRANSIENT_FETCH`来て `SOURCE_FORMAT`運用判断とはどう違うの?
5. 診断エンドポイントを read-only に置く理由は?
6. `fingerprint`何らかの状況で役に立ち、今ではなぜユニークな制限を取っていませんか?
7. このデザインは、その後、Full Run HistoryまたはRetry Queueに拡張できる点はどこですか?
