---
title: 実験ダッシュボードで0%と未測定を区別する
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Evaluation
  - Backend
  - Frontend
  - Architecture
  - Testing
summary: 実験JSONはSpring Boot
  DTOとZod認証を通じて研究画面に接続され、null、いくつかの出力の欠如、小さな煙のサンプルの制限を保存し、ダッシュボードが数字の意味を変えないようにしました。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-research-artifact-dashboard.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: ja
translationSource: df679a108d69920d24415b0c403067f569f26069d2a9c08b2e6e728098262447
translationAnchors:
  - 실험-대시보드에서-0와-측정-없음은-다르다
  - 숫자를-화면으로-옮길-때-잃기-쉬운-정보
  - 결과를-복사하지-않고-읽는-경로를-만들었다
  - null을-0로-바꾸면-다른-질문에-답하게-된다
  - 한-파일이-없다고-모든-근거를-감추지-않았다
  - 검증
  - 화면이-완성돼도-실험-범위는-그대로다
---

# 実験ダッシュボードで0%と測定が異なります

> 実験結果を製品内で読み、サンプルと欠けている根拠まで伝達させた。

## 数字をスクリーンに移動するときに簡単に失う情報

検索実験が完了すると、スコアと時間はJSONファイルに残ります. ファイルを1つずつ開くと基礎を確認できますが、最初に見る人は検索方法による結果と評価範囲を共に理解することは困難です。 `/research` 保存された実験結果から検索方法による結果と評価範囲を収集する。

ダッシュボードが存在するという実験的な根拠は増えていない。既存のレトリヴァル・グラフ・ドームは6つの記事と3つの検討された質問を使用した.拡張カタログには41つの記事がありますが、同じ規模のレビューラベルを備えたベンチマークとは言いません. 数字を良く見えるように移動するプロセスで2つの範囲を混ぜると、画面はオリジナルよりも強力な主張をします。

この記事では、指標を新しく計算するよりも、保存された基礎をAPIとUIに移すことによって解釈条件を維持する方法について説明します 実験結果・運用レポート・品質指標を製品画面に接続する際にも同様の判断が必要です。

## 結果をコピーせずに読む道を作りました。

| 方法 | ポイント | 維持しなければならないこと |
| --- | --- | --- |
| フロントエンドにコピー | 画面を小さく始めるのは簡単。 | オリジナルの変更と画面値が矛盾しているかどうかを確認する |
| レポートリンクのみ提供 | エラーとエラーの範囲が小さい。 | 複数のファイルの範囲を直接接続する |
| バックエンドは、DTOに生産物を提供します。 | ファイル・失敗処理とスクリーン契約分離 | ルート設定・マッピング・API・スクリーンと共に管理 |

選択した構造は3番目です. frontend は Spring Boot だけを呼び出すプロジェクトの限界を維持し、実験ファイルを読み取る責任を backend に置きます. 図書館はタブレット・インデックス・パネル・制限で始まりました。

```txt
저장된 retrieval / graph / catalog JSON
  → ResearchArtifactReader: 파일 읽기와 JSON 파싱
  → ResearchOverviewService: 영역별 DTO와 경고 구성
  → GET /api/research/overview
  → frontend Zod 검증
  → /research의 표·상태·제한 사항
```

この GET は実験 runner または projection rebuild を実行しません. 読み取るファイル ルートも service に固定されています. ディレクトリ名 `latest` 新しい実験とは言えないので、カタログIDと出力の生成ビジョンを一緒に確認する必要があります。

最高の回答 `generatedAt` APIの反応を構成し、それぞれの領域に `generatedAt` オリジナルのJSONで読む. 画面上部のGeneratedの日付だけを見て、その日の実験を再実行したと解釈する必要はありません. APIは2種類のビジョンを提供しますが、画面は上の応答ビューと拡張カタログビューのみを表示します. Retrieval·graphのオリジナルの生成ビューをスクリーンに表示することは次のことです。

## null を 0% に変更すると、別の質問に答えます。

グラフの質問に基づいて、 `postgres vector search` の `reasonCoverage` 行って `null` あれ?その項目。 `graphReasonedCoverageAtK` 値は0で、二つの価値が共通している理由から保存する必要があります。

| 値段 | この契約の意味 | 怒るなら |
| --- | --- | --- |
| `reasonCoverage: null` | 説明カバーに値しない。 | `n/a` |
| カバー価格 `0` | 指標の値は0。 | `0%` |
| `available: false` | その領域の供給はできない。 | 理由が無いので、 |

`reasonCoverage` バックエンドDTOとフロントエンドZodスケジュールでnullableです。 `formatPercent()` null を最初に確認した後にのみ割合を表示します. すべての結論を 0 で満たすと、読みやすくなるにもかかわらず、オリジナルが言わなかった失敗を生み出します。

Zod はフィールド形式を検証し、ラベルの有効性や graph reason の事実性を判断しません. この dashboard が表示する graph reason は、プロジェクションに保存された説明であり、独立して確認された事実の説明であることを保証しません。

## 全てのファイルが隠されていないという。

`ResearchArtifactReader` ファイルがない場合、または JSON パッシングが失敗した場合 `Unavailable` サービスは retrieval·graph·拡張カタログをそれぞれ構成し、一つの領域を読まないにもかかわらず別の領域の結果を残します。

グラフ内でも責任を再度分けました. summary は正常です. 質問別ファイルだけがなく、または必要なフィールドを読むことができない場合は、グラフ全体を unavailable に変えることはできません. summary を保持し、質問別テーブルを空白させ、その後 warning を追加します. いくつかの根拠のない状態を完全な結果のように隠さずに読むことができる結果を残します。

この処理は、バックエンドが有効でないDTOを作成するときの行動です. API全体が失敗した場合、または回答がZod契約を破った場合、フロントエンドは完全なエラーとリトリーを表示します. 「いくつかのエラーが私も常に残りの領域を見ることができる」という保証の構造ではありません。

## 検証

2026-11-03の配置では、バックエンドで合計344件のテストとチェック、フロントエンド70件とlint·buildが通過しました ファイルマッピング・API・Zodとスクリーンフィクチャーの契約を確認し、オペレーティングダッシュボードを再起動したり、実験を再起動したりしませんでした。

実施・fixture と保存された JSON も対立しました. ファイルを読み確認した範囲は次のとおりです。

| 保管基準 | 読み確認の範囲 |
| --- | --- |
| 回収比較 | `api-ready-2026-06-02`, 記事 6 ・ 質問 3 ・ K=5, 2026-06-02 生成 |
| グラフ概要 | 同じ 6·3 範囲、2026-06-04 生成、小さなサンプルと遅延解釈の警告 |
| グラフ By-Query | `postgres vector search` の `reasonCoverage=null` |
| 拡張カタログ | `api-ready-2026-06-05` 記事 41件 |

これはファイルを読んだ結果であり、現在のサービスが同じファイルを配布して提供しているかどうかを確認する結果ではありません。 `draft_only` 来 `blocked_until_reviewed_labels` サービスが指定する現在の応答ポリシーです.リアルタイムのラベルレビュー状況を自動的に集める機能として解釈されるべきではありません。

[2026-07-12 実施記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-07-12-dev-log.md) research backend focused 検査を通過し、 frontend focused 4 ファイル・11 テスト、合計 8 ファイル・41 テストと lint·build を通過しました. 当時、バックエンド全体の検査は Docker に接続できず、218 のうち 30 が失敗し、API エンジンは PostgreSQL 接続を拒否してブロックされました. これを実施するエラー修正完了または runtime 通過に変更されていませんでした。

その後 [2026-10-10 記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-10-dev-log.md) バックエンドで全テスト/チェック 218 件と PostgreSQL を使用した research runtime smoke が確認され、その後の確認があり、7 月に確認されていないという事実が日付を共有する必要があります。

下のコマンドは、その契約を再確認するための道のみです この配置では、この検査を含む全テストを実行しました。

```bash
# backend/에서: 운영 서비스와 별개인 research fixture 검사
./gradlew test --tests 'com.sigak.research.*'

# frontend/에서: overview 계약과 화면 fixture 검사
npm test -- research.test.ts ResearchPage.test.tsx
```

検査コード [研究サービステスト](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/research/service/ResearchOverviewServiceTest.kt) null に保存され、質問によるファイルエラーの一部が保存され、 [ResearchPage テスト](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.test.tsx) 各領域の unavailable と全体のリクエストの失敗が分けられています. fixture を読んだ事実だけで実行成功や検索品質を主張していません。

## 画面が完成したら実験範囲は同じです。

この構造は、保存された基礎を検索して読む時間を減らす。代わりに、バックエンドはファイルの位置とスケジュールを調整し続ける必要があり、フロントエンドが表現できる指標にも明確な契約があります。データが大きくなることは自動的により良いベンチマークになるものではありません。

null を保存するポリシーも各フィールドで確認する必要があります. 現在の retrieval system の macro 指標は数を要求します. すべての検索が失敗した実験で macro 値が null である場合、コード上の mapper はその retrieval エリアを unavailable と処理します。 `reasonCoverage` null のサポートをすべての指標に一般化することはできません. 失敗した実験も画面に表示するには、合計と DTO・Zod・ディスプレイ契約を共に拡張する必要があります。

RAG 応答品質・トークン・コスト・失敗のケースゾーンは、初期のダッシュボードの実施範囲ではありません。後継評価の結果が準備されたとき、別々の契約に接続する必要があります。既存のリトリーバル指標の分散と失敗の解釈 [検索評価](https://yonghyun-blog.vercel.app/blog/sigak/2026-11-03-strict-hybrid-public-search-evaluation) で取り扱う。

判決を確認するために [地域マッピングサービス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt), [ゾウ契約](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/research.ts), [画面のフォーマット・Unavailable処理](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.tsx) 順序で読むことができます。

- 0%, n/a, unavailable を 1 つの値に組み合わせると、どのような情報が消えますか?
- グラフ概要と質問による証拠が失敗したとき、なぜ互いに異なりますか?
- APIが今日応答したという事実と実験が今日実行されたという事実の区別はどこにあるのでしょうか。

コード・生産対比と文書作成・文書レビューにはCodexを使用したが、別々の読者や雇用担当者が評価した結果を主張する文字ではない。
