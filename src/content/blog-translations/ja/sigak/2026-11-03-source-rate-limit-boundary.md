---
title: HTTP 429のリトライを配信元の取得処理に置いた理由
date: 2026-11-03
type: debugging
project: sigak
tags:
  - Backend
  - Collection
  - Debugging
  - Spring Boot
  - Testing
summary: arXiv コレクションの 429·timeout レコードから始まり、ホストごとにリクエストの間隔、制限された再起動度、新しい JVM
  の間で cooldown を分割したデザインを検討します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-source-rate-limit-boundary.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-url-source-registry-and-archive-retention
translationLocale: ja
translationSource: 1b43114cae76d0f088ce62edeb5943641a64a612f24d00c1c8377ff6022a99dd
translationAnchors:
  - 429-재시도를-source-fetch-경계에-둔-이유
  - 재실행할-수-있다는-진단만으로는-복구되지-않는다
  - 문제의-책임이-있는-http-경계에-정책을-둔다
  - 요청-간격과-재시도는-서로-다른-두-대기다
  - 새-jvm은-이전-요청-시각을-기억하지-못한다
  - 실제로-기다리지-않고-대기-정책을-확인한다
  - 검증
  - 선택의-비용과-코드에서-다시-볼-지점
  - 다시-설명할-질문
---

# 429 リサイクルをソースフェッチの境界に置く理由

> 失敗が再起動可能であることを記録し、次のリクエストをいつ送るかをコントロールすることを分離しました. arXiv の HTTP fetch 範囲は、リクエストの間隔と制限された再起動を担当します。

## 再実行できるという診断は回復しない。

Sigak は、複数のテクノロジーの文字源を輸入し、PostgreSQL に保存するサービスです 2026-06-03 収集拡張中 arXiv から `429 Too Many Requests` 同じ実行で他の arXiv ソースが成功しました。 `FETCH_SOURCE` 段階 `TRANSIENT_FETCH`, `retryable=true` 記録されたが、実際の待機・再生も実行者はいなかった。 [当時の障害記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-arxiv-rate-limit-dev-log.md)

`retryable=true` オペレーターが失敗を解釈する兆候です。再実行すると成功するという保証も、すでに再実行しているという兆候でもありません.要求方法が同じなら、人が再実行しても同じ原因を繰り返すことができます。

この記事では、2026年6月にこの問題に対処する方法を説明します。 **現在、SigakはArXivの収集を中止しています。** D. 2026-11-02 に既存の 6 つのソースを無効にし、Toss·Woowahan·NAVER D2万を有効にしました. 既存の記事と概要の歴史は保存されました. 実施が残っているものと現在そのソースを収集するものは別です。 [現在の政策記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/STATUS.md)

## 問題の責任を持つHTTP境界線に政策を置く

選択したソースを回転し、結果を集める階段 `CollectionRunService` 一つ一つの源を fetch と parse の流れ `SourceCollectionService` HTTPの要請 `SourceContentFetcher` 分かち合う。

| 選択 | 良い点 | 受け取るポイント |
| --- | --- | --- |
| 失敗記録後、手動再実行 | 変化は小さい。 | 次の要望の視野をコントロールできない |
| Run 全体で共通の retry | ひとつの場所で再編 | 成功したソースまで取り戻すか、遠隔ホストポリシーを混ぜる |
| すべての HTTP fetch に同じ retry | 共通ロジーの再利用 | 出力による失敗の意味と許容要求速度の違い |
| 特定のホストのFetchにポリシーを適用 | 失敗の原因に近づく | フェッチャーの発見 |

最後の方法を選択しました. Parser または persistence で例外を超える前に HTTP 通話の失敗を処理し、コントローラー と コマンド ランナー が同じ待機ルールを複製する必要はありませんでした. 当時問題が発生したホストに範囲を狭め、新しい scheduler または 一般的な retry queue が延期されました。 [設計の範囲と代替](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-arxiv-rate-limit-design.md)

## 要望の間隔とヤシドは、お互いの2つの期待です。

現在のFetcherはURLのホストが正確です。 `export.arxiv.org` その他のソースには arXiv 専用ポリシーが適用されていません. arXiv ルートには 2 種類のエアコンがあります。

```txt
fetchArxiv
  -> gate: 마지막 요청 시작 시각을 읽고 최소 간격 대기
  -> fetchOnce: 실제 HTTP 요청
  -> 429 / 전송 오류라면 남은 retry 횟수 확인
  -> retry delay 대기
  -> 다시 gate를 거쳐 요청
```

ゲートは通常の継続的なリクエストがあまりに薄くならないようにする。 Retry delay は失敗回答後の待機時間を設定します. 再起動リクエストもゲートを通して、最後のリクエストのスタートビジョンと間隔を再確認します。 [フェッチャー・ゲート](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

| 設定 | 基本料金 | 適用対象 |
| --- | --- | --- |
| `minRequestInterval` | 3秒 | arXiv リクエスト開始間隔 |
| `maxRateLimitRetries` | 2回目 | HTTP 429 以降の追加試み |
| `rateLimitRetryDelay` | 30秒 | 適用 `Retry-After` 行かないとき |
| `maxTransientFetchRetries` | 1回目 | `ResourceAccessException` その後の追加 |
| `transientFetchRetryDelay` | 5秒 | 送信エラーも待つ。 |

この値はSigakの設定のデフォルト値です 当時のデザインは arXiv の使用制限に基づいて作成されましたが、この記事では外部ポリシーの最新内容を再確認していません 現在の外部サービスの普遍的な許可値またはリハビリ認証に基づいて読むべきではありません。 [設定コード](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/config/CollectionHttpConfig.kt)

429 回答 `Retry-After` 次元単位値または HTTP 日付を解釈します. 量の待機時間を得られない場合は、基本30秒を費やします. 429 と送信エラーのリトリー数はそれぞれ減少し、残りの回数がなければ例外を上に送ります. ここでは、回数制限は全時間制限とは異なります. サーバーは長い `Retry-After` 送れば、待機も長くなるかもしれないし、現在の実施ではその値段に別々の損害を置いていない。 [ジャスティー・ヘッダー処理](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

コードは、当時のレッドタイムアウトだったが、現在のコードのキャッチ対象は、 `ResourceAccessException` したがって、テストに取り組んだタイムアウトケースと転送エラーの全分類は、同じ範囲のサーバー検証として使用されていません。

## 新しいJVMは以前のリクエストビューを覚えていない

一つのプロセスでタイムスタンプを記憶するだけで、短く繰り返されるコマンドの実行を妨げるのは難しい。 `bootRun` 収集して終了して再起動すると、新しいJVMには以前のタイムスタンプがありません。

次のデザインは、最後のリクエストのスタートビューをローカルファイルに保存しました。 `${java.io.tmpdir}/sigak/arxiv-export-fetch.cooldown` 設定を変えることができます。 `FileChannel` ロックで読み、空気、視覚書き、fetchの範囲を保護し、再度の頻度と遅延の判断は fetcher に残されました。 [クロスルーンデザイン](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-05-arxiv-cross-run-cooldown-design.md)

このゲートは、同じ状態ファイルを共有するローカル実行のみを調整します. ファイルが消えたり、別のルートを使用した場合、以前のリクエストビューを共有することはできません. 他の機械や偶然の外部クライアントに調整する分散制限はありません. 間違ったタイムスタンプが無状態で処理されます. 損傷したファイルを fail-closed で阻止することを主張することはできません。 [視覚・ロック処理](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt)

## 本当に待つことなく、待望政策を確認する。

気候ポリシーを実際の睡眠で検査するたびに、テストが遅くなり、環境に衝撃を与える。 `Clock` そして、 `SourceFetchDelay` テストの遅延は待機時間を記録し、偽の時計を前進させます。

`HttpSourceContentFetcherTest` 継続的な要求の3秒間隔、他のホストの回転、 `Retry-After: 7` 7秒の待機、数回の消失、タイムアウト後5秒の待機、同じファイルを書く2つのフェッチャーのコールダウンを検証します. HTTP回答もモックとして提供されます. 2つのフェッチャーテストは共有状態を確認しますが、実際の別々のJVMの同時にロック競争まで検証するテストではありません。 [テストコード](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/collection/service/HttpSourceContentFetcherTest.kt)

## 検証

2026-11-03の配置では、バックエンドで合計344件のテストとチェックが通過され、ローカル・フィクターのリクエスト・タイムポリシーを検証し、実際の arXiv API を再呼び出したり、現在の外部ポリシーを再確認したりしない。

このセクションは、上記のコードと過去の記録との対比の結果です レコーディング担当者は、テストまたは実際の arXiv 呼び出し、サービスの再起動を別々に実行していません。 **日付の発展のロゴで引用された結果** すべて。

| 日付 | 記録された結果 | 解釈 |
| --- | --- | --- |
| 2026-06-03 焦点・収集回復・バックエンド `test`/`check` | `BUILD SUCCESSFUL` | Mock ベースのポリシーと回復検査を通過記録 |
| 同じ日 runtime smoke 1·2 | 各 `PARTIAL` 5件中4件の成功、1件の失敗 | Read timeout 続きを読む |
| 同じ日 runtime smoke 3 | `PARTIAL` 失敗は429。 | 外部の失敗は消えない。 |
| 2026-06-05 cooldown 後 単一 runtime smoke | `COMPLETED`, ソース 5/5/0, 記事 25/15/10/0, 8,125ms | 一回の修復確認。 |
| 2026-06-05 クロス走り焦点・バックエンド `test`/`check` | `BUILD SUCCESSFUL` | 共有ファイル cooldown と設定回復確認記録 |

ランタイムの記事数は発見/リリース/ダブルスキップ/失敗順です. 8,125ms は単一の収集時間であり、レトリーポリシーのパフォーマンス改善のスコアではありません。 [6月3日記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-arxiv-rate-limit-dev-log.md), [6月5日記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-05-dev-log.md), [共有ファイル検証記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/STATUS.md)

未確認は現在の外部APIのポリシー・利用可能性、実際の複数のJVM同時に実行、複数の機械調整、長期連続作業です。現在の無効性源を再起動することは、この記事の検証範囲ではありません。

## 選択のコストとコードで再見するポイント

ホストに制限されたポリシーは、他のソースの動きに触れる範囲を減らした。代わりに、ソースが増加すると、ホスト四半期を継続し、共通のポリシーモデルに移動するかどうかを再決定しなければなりません. ローカルファイルは別々のストレージなしで実行状態を残しますが、ファイルの位置と保存寿命に依存します. 空気中に呼び出しのトレードを占めているので、大規模な並行収集の実行モデルとしてそのまま拡張することも負担があります。

| ファイル | 確認する質問 |
| --- | --- |
| [ソースコレクションサービス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt) | ゲートの最小距離とフェッチャーのリトリーはどこで分けられますか? |
| [コレクションHttpConfig.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/config/CollectionHttpConfig.kt) | どの値が設定され、どの clock・delay を注入しますか? |
| [HttpSourceコンテンツFetcherTest.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/collection/service/HttpSourceContentFetcherTest.kt) | 実際の睡眠・外部APIなしで何を検証し、何を失うのか? |

## 再度説明する質問

1. `retryable=true` 自動リトリの実行とはどのような責任があるのでしょうか。
2. リクエスト間隔、 retry delay、 timeout、全期限はそれぞれ何を制限しますか?
3. なぜソースIDよりもリモートホストに基づいてポリシーを適用したのか?
4. In-memory timestamp が新しい JVM の間の cooldown を保証できない理由は何ですか?
5. 同じファイルを書く2つのオブジェクトのテストと実際の複数のプロセステストの違いは何ですか?
6. Mock テスト通過と runtime `PARTIAL` 同時に記録する理由は?

この記事は6月の障害記録と現在のコードをCodexと対比して再構成しました.当時のユーザーの個人的な判断プロセスや独立実施かどうかは推定されていません.説明の基礎は公開デザイン・コード・実行記録であり、オペレーティングポリシーは現在の無効状態に基づいて読むべきです。
