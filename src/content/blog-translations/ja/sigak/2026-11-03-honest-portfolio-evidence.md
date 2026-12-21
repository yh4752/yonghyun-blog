---
title: 小規模な実験結果をポートフォリオの根拠として公開する基準
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Documentation
  - Evaluation
  - Architecture
  - Testing
summary: 6 記事・3 質問の smoke の検索結果を品質主張に満たさずに公開された方法を調べる Catalog と label の関係、
  unknown と 0 の違い、公開再現の道と残りの限界を実施する基礎に結びつける。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-honest-portfolio-evidence.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
  - sigak/2026-11-02-url-source-registry-and-archive-retention
translationLocale: ja
translationSource: 4eeb122d51cbd643939078f0c91d0e4311bf405a9c09bff07bcb6a670b5be13d
translationAnchors:
  - 작은-실험-결과를-포트폴리오-근거로-공개하는-기준
  - 동작하는-기능을-보여줄-때-생기는-설명의-빈틈
  - 공개를-미루는-것과-주장을-제한하는-것은-다르다
  - 데이터-수가-늘었다고-평가-근거도-커지지는-않는다
  - 숫자-0을-적기-전에-무엇이-없었는가를-구분한다
  - 재현-경로와-현재-운영-보장은-나눠서-적는다
  - 검증
  - 공개-자료를-유지하는-비용
  - 코드에서-다시-볼-지점
  - 다시-설명할-질문
---

# 小さな実験結果をポートフォリオに基づいて公開する基準

> 実施が結びついた理由と検索品質が良かった理由を分け、公開資料ごとにデータ範囲・時点・不検証項目を共に残した。

## 動作する機能を示すときに発生する説明の空白

Sigak は、テクノロジーのテキスト収集、PostgreSQL 保存、キーワード・ベクトル検索、関連トピック タグを結びつけるサービスです. この流れをポートフォリオで表示するには、実行方法だけでなく、確認したものを伝える必要があります。

しかし、検索結果が出た画面とスコアを持つテーブルだけが不十分です. どのカタログの質問が何つあるか、ラベルが検討されたか、失敗した平均かどうかを知らないなら、読者は実施状態よりも強力な結論を読むことができます。

2026年6月の文書整理で選ばれた方向は、新しいラベルを作る前に公開可能な根拠を明確にすることだった。既存の煙を保存し、READMEとデモストリームを結びつけるが、拡張ベンチマークの主張はレビューされたラベルから残された。この記事はダッシュボードスクリーン実装よりも **文句を解除する際の契約** 取り扱う。 [ドキュメンタリー計画](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/plans/2026-06-08-portfolio-demo-docs-refresh.md), [当時の作業記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-08-dev-log.md)

## 公開を延期し、主張を制限することは違う。

| 選択 | 得点 | 残りの問題 |
| --- | --- | --- |
| 大評価が終わるまで公開する。 | ミオンの誤解を減らす | 既に接続されている実施を検証するためのルートも遅くなりました。 |
| トップポイントを中心にポートフォリオを構成 | 結果をすぐに読む。 | 小さなサンプルとモデル・データ条件 |
| 小さなアーティファクトを公開し、主張の範囲を一緒に暗くする | 実現・失敗・再現ルートを今見直す | メイドとミサイルも管理し続ける。 |

READMEはサービスの限界を説明し、デモドキュメントは実行と予想信号を指導し、Artifactは当時の入力・結果・警告を保存します。 [READMEの評価範囲](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md), [地元デモ流](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/DEMO_FLOW.md)

## データの数が増えると評価も増えない。

保存されている2つのカタログは異なる役割を果たします。

| 入り口 | 範囲 | 公開データの中でも |
| --- | --- | --- |
| `api-ready-2026-06-02` | 6件の記事、レビューされた3件の質問 | レトリヴァル・グラフ・ドーム(Retrieval Graph Smoke) |
| `api-ready-2026-06-05` | 記事 41件 | より大きな評価のためのカタログ; 別々の reviewed label が必要 |

41カタログがあるため、既存の3クエリーランキングを41記事の評価結果として説明できない。 ラベルが指摘する記事IDとカタログ識別子は正しくなり、より大きな候補者集で検索も再実行しなければならない。 カタログのサイズと正答判断のサイズは異なる情報です。 [実験データ・解釈](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/README.md)

レトリバルアーティファクト `catalogArticleCount=6`, `evaluatedQueryCount=3` そして、小さなラベル/カタログを警告するフレーズが一緒です。 `bestObservedSystemsByMetric` またその実行で観察された項目です.これを「一般的に最高の検索方法」に変更すると、基礎よりも結論が大きくなります。 [実際の比較 JSON](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/retrieval/latest/metrics.comparison.json)

同じ理由で現在のサービスの記事数が増えても、古いアーティファクトのサンプル数は変わらない。現在のカタログと過去の評価のスナップショットは別々に読むべきです。この記事のコード・材料リンクはすべて `2b80dd2` commit に固定され、それぞれの結果の生成時刻は artifact 内で確認できる。

## 数字を数える前に「何事もなかったか」を区別する。

グラフアーティファクト `postgres vector search` 質問の違いは具体的です。 `graphContextCoverageAtK` 0 です。 `reasonCoverage` は、 `null` グラフが追加に結びついた関連項目のカバーは0で観察されたが、理由を評価する対象がない状況の割合まで0%に変更されなかった。 [質問原件](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.by-query.json)

この違いは言葉にも影響する。

| データの状態 | 使える説明 | 避けるべき説明 |
| --- | --- | --- |
| カバー `0` | 質問で測定されたカバーは 0 | グラフ機能全体無用 |
| `reasonCoverage=null` | 割合は火。 | 説明品質 0% |
| Artifact ファイルなし·パッシング失敗 | 根拠は読めない。 | 実行失敗率100%またはパフォーマンス0 |
| 生成評価なし | 正確な答え検証 | 間違いなし |

ここでは unknown は 1 つのドメインの状態名ではありません. まだ測定されていない場合、現在の割合が適用されていない場合、資料を読んでいない場合は文脈によって区別することを意味します。 `null` 全てを一つの失敗の理由として解釈する必要はない。

バックエンド回答もこの違いを保存します. Nullable の値を保持し、フロントエンドの Zod スケジュールでも許可されます。 `null` を `n/a` 領域の必須アーティファクトを読むことができない場合 `available=false` グラフは、単なる質問資料がなければ、概要を維持し、警告を追加します.既存の研究資料を読むAPIでは、「材料なし」を0に変換しない。 [バックエンドマップ](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt), [アーティファクトリーダー](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchArtifactReader.kt), [フロント契約](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/api/research.ts)

## 再生ルートと現在の運用保証を共有する

公開再生ルートは、コード、入力、実行方法、結果の接続を読者がフォローできるようにします リモートサーバーが継続的に起動しているという保証とは異なります。

Sigakのデモドキュメントは、コレクションの発見・リリース・ダブル・スキップ・失敗数を最初に見て、PostgreSQLで各プロジェクションを再構築して検索モードとグラフコンテキストを確認するように構成されています。『結果が見える』では止まらず、どのルートが動いたかを調べます。 [デモ文書](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/DEMO_FLOW.md)

原材料の時間も分けなければなりません. 研究 overview のトップレベル `generatedAt` API の回答を構成する現在の視点です. Retrieval·graph セクション `generatedAt` 6月の実験が新しく実行されていないという答えを受け取った。 [視覚マッピングコード](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/research/service/ResearchOverviewService.kt)

また、ドキュメントが存在するという事実だけでは、現在のチェックアウトのすべてのオペレーティングコマンドが確認されていません。 `github-blog` 収集サンプルは、現在のソース無効性ポリシーと共に読み取る必要があります. 再生性は、コード・設定・ドキュメントが変更されるたびに再確認する必要があります。 [現在のアクティブなポリシー](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md)

## 検証

2026-11-03の配置では、バックエンド344·check、フロントエンド70·lint/build、Node評価ツール81、RAG fixture70が通過しました。原材料のマッピング・スクリーン・コレクション契約を検証し、新しい品質実験・運用配布・外部読者評価は行われていません。

README・デモ・アーティファクト JSON・マッピングコードも読み、説明に反対しました. オペレーティングサービス smoke は再実行されていません。 **既存の記録と現在保存されているデータを提供する** 分かち合ったチケット。

| ベース | 可能な確認 | ここで主張していないこと。 |
| --- | --- | --- |
| 既存のレトリバル比較 JSON | カタログ 6 質問 3 入力範囲と警告 | 広い質問分布における検索の優位性 |
| 既存のグラフ 質問 JSON | カバー 0 `reasonCoverage=null` 現実のケース | グラフの正確な理由 |
| 2026-06-08 ドキュメントワークログ | 既存のアーティファクト接続・古い文字確認記録 | 同じ日サービス全煙・テスト再実施 |
| 研究マッピング・フロントエンドスケジュール | Nullable・unavailable を表示する | ブラウザー・オペレーティング状態 |

その時、グラフ・サマリーもPublic APIの回転時間を純粋なNeo4j query時間として読まないで、保存された relation reasonを独立して確認された事実説明として読まないように警告します。 [グラフアーティファクト](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.summary.json)

未確認は reviewed labelを拡大した検索品質、長期無休の操作、他の環境のクリーン実行、現在の配布状態です。過去に実行されたテストがあるという記録は保存されていますが、この記録のレビューの実行結果として変更されていません。

## 公開データの維持費用

主張を制限すると、プロジェクトを1つの高いスコアで説明するのは難しくなり、代わりに読者はどの部分が実施され、どの結論にデータが必要なのかを確認することができます。

READMEは現在の製品を説明し、アーティファクトは過去の実験を保存するので、両方を同時に更新する必要はありません。データセット・モデル・ドキュメント契約が変更された場合、新しい根拠が必要な主張とそのまま残す可能性のある過去の記録を共有しなければなりません。小さなMVPでは、この管理範囲を受け入れ、公開実験プラットフォームや自動根拠検査も作成されていません。

## コードで再度見る

| ファイル | 検査する。 |
| --- | --- |
| [レイアウト.md](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/README.md) | 実施された機能と smoke-only 評価を共に説明する場所 |
| [メトリック.comparison.json](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/retrieval/latest/metrics.comparison.json) | カタログ・質問数・観察された最大値・警告のリンク |
| [graph-context.metrics.by-query.json を参照](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/results/graph/latest/graph-context.metrics.by-query.json) | 同じ質問で0とnullが異なる理由 |
| [検索結果Test.kt](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/test/kotlin/com/sigak/research/service/ResearchOverviewServiceTest.kt) | Nullableベースを保存する回帰条件 |
| [研究ページ.tsx](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/src/pages/ResearchPage.tsx) | 火の割合 `n/a` 標識する条件 |

## 再度説明する質問

1. なぜ6点から41点に増えても、既存のスコアのサンプルが増えないのか?
2. Smoke で機能接続を確認し、関連性質を確認する理由は何ですか?
3. Coverage 0 不適用 null, artifact unavailable をどの文字で説明するか?
4. なぜAPI応答生成ビジョンと実験アーティファクト生成ビジョンを区別する必要がありますか?
5. 過去のデモコマンドと現在のソースポリシーが変わった場合、何を再確認する必要がありますか?
6. プロジェクトを直接検討する人には、最初にどのような限界を知るべきか、結果を誤解しない?

この記事は公開コードと記録をコードックスと対照的に作成しました. ユーザーの個々の理解や直接レビューの範囲を作り出さなかった. 雇用読者が確認できるのは公開されたデザイン・実装・検証の結びつきであり、独立した実施または説明能力がこの資料のみで代わりに証明されることはありません。
