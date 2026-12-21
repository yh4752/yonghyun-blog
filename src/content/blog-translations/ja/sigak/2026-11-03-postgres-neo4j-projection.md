---
title: 記事の原本をPostgreSQLに残し、Neo4jを再構築可能にした理由
date: 2026-11-03
type: architecture
project: sigak
tags:
  - Database
  - PostgreSQL
  - Architecture
  - Backend
  - Search
summary: 記事の関係を Neo4j にプロジェクトしたが、PostgreSQL をオリジナルとして保ちました
  関係文書を読む限界、全体的な再構築のコスト、グラフ障害が詳細な本文を妨げない API デザインと認証の限界を整理します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-postgres-neo4j-projection.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-05-28-postgres-source-of-truth-elasticsearch-projection
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: ja
translationSource: 4de5855683e678e02223c4bd6ff51751999703583a3c709404d04999985909b0
translationAnchors:
  - neo4j를-다시-만들-수-있게-두고-기사-원본은-postgresql에-남긴-이유
  - 관련-기사-id만으로는-관계를-설명하기-어렵다
  - 그래프-기능을-한-번에-넓히지-않았다
  - 원본에서-그래프-문서로-바꾸는-경계를-만들었다
  - 전체-재구축은-복구를-단순하게-하고-비용을-남긴다
  - 상세-본문과-그래프-문맥의-실패-범위를-나눴다
  - 검증
  - 다시-설명해-볼-질문
---

# Neo4j を再構築するために記事のオリジナルが PostgreSQL に残された理由

> 記事と関係のオリジナルは PostgreSQL が担当します. Neo4j はその関係を検索するためのコピーとして作成し、検索の失敗は詳細スクリーンの補助情報で処理されます。

## 関連記事は、関係を説明するのは難しい。

Sigakはテクニカル記事を収集して検索と概要を提供するサービスです 記事の詳細には関連記事のリストもあります 関連記事のIDとタイトルを表示すると移動が可能ですが、2つの記事がどのようなテーマを共有し、なぜ結びついているのかを知るのは難しいです。

PostgreSQL にはすでに記事、テーマ、記事間の関係と理由を保存する構造がありました. Neo4j の導入の最初の範囲は、このデータをグラフ形式で調べ、詳細画面を改善することでした. 新しい関係を LLM に抽出したり、グラフに従って回答を生成する機能も含まれていませんでした。 [当時の設計文書](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-neo4j-graph-projection-design.md) この境界線が定められています。

ここで最初に定義すべきことは、ストレージの責任だった。記事のタイトルが変更されたり関係の理由を修正したとき、どの側がオリジナルであるかが不明になったら、グラフ検索よりも同期の問題が大きくなります。SigakはElasticsearchとQdrantに適用された原則をNeo4jにも維持しました。オリジナルはPostgreSQLの一つであり、残りのストレージはオリジナルから再生するプロジェクションです。

## グラフ機能を一度に拡張しない

次のアプローチを比較した。

| アクセス | 確認できるもの | 一緒に増加する負担 |
| --- | --- | --- |
| 保存された関係をプロジェクトし、内部の API で検索する | グラフ救済、関係の理由、再構築結果 | コピーの更新時刻と検索失敗処理 |
| プロジェクションと公開の詳細 | ユーザースクリーンで直接関係を確認する | ストレージ・検索・公開 DTO・スクリーンと障害処理を同時に検証 |
| グラフ評価から設計 | 研究指標と直接接続 | プロジェクションがない入力と失敗の原因を分離する困難 |

最初の実施は、最初のアプローチを選択しました。内部APIでノード・関係数と文脈調査を確認した後、公開の詳細画面に接続しました. そうすれば、保存された関係が調べられていない問題と関係自体が不正確な問題を共有することができます. ただ、Neo4jがPostgreSQLの関係調査よりも速く、またはより有用であるという比較実験を実行しませんでした. まず、保存・検索流を確認し、オリジナルの責任を一箇所に置くことを選択しました。

## オリジナルからグラフ文書に変更する限界を作成しました。

流れは次のようだ。

```txt
PostgreSQL: 기사 / 주제 / 관계와 이유
  → ArticleGraphProjectionReader
  → 그래프 전용 문서
  → Neo4j: Article / Topic / HAS_TOPIC / RELATED_TO
  → 내부 문맥 조회 → 공개 graph-context 응답
```

一般的な記事回答 DTO は再利用されていません。 `ArticleResponse` 関連する記事のIDは関係の理由や関係の種類はありません. グラフ再構築にはその情報が必要なので、専用リーダーがエンティティの関連データを読み、小さな文書に変換します。

[記事編集編集](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/ArticleGraphProjectionReader.kt) 公開可能な記事を読んだ後、そのIDセットを作成し、関係の到着点もこのセットに属する場合にのみドキュメントに入ります。

```kotlin
if (targetArticleId !in apiReadyArticleIds) {
    null
} else {
    ArticleGraphRelationDocument(
        sourceArticleId = articleId,
        targetArticleId = targetArticleId,
        relationType = relation.relationType.name,
        reason = relation.reason
    )
}
```

関係がオリジナルに存在する理由だけで、プライベートの対象をグラフに引き寄せないようにする条件です。テーマは前後空を除去し、噂者に変更された名前を識別者として使用します。表示名と順序は別々に保存されます。 `Graph RAG` 来 `graph rag` 合うが `Graph RAG` 来 `knowledge graph` 同一のテーマに合わない.同語とハンジ表現を結びつける作業は、この規制化を保証するものではない。

Neo4j は、タイトル・ソースのような記事のメタデータとテーマ・関係の理由を保存します. オリジナルの本文、概要専門、インベディングベクターはグラフドキュメントに置かれません. 記事自体を示すデータは PostgreSQL の境界線で読み、グラフは接続文脈を改善します。

## 整備は回復を容易にし、費用がかかります。

[Neo4j インデックス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/Neo4jArticleGraphProjectionIndexer.kt) 記事のIDと規制されたテーマ名に独特の制限を作成します。その後、 Neo4j の書き込みトランザクションで存在する `Article`·`Topic` ノードを削除し、記事、テーマ、関係を再編します。

個々の変更イベントを無駄に再生する必要もなく、現在のオリジナルとしてコピー全体を回復する方法です。関係スキマナ・テーマ規格化が変わったときも同じ道を歩みます.記事数が増えると全体の再構築費用も増えます.現在の実施は文書と関係を回転し、クエリを送るため、大規模な適用性能を証明した構造として解釈されるべきではありません。

削除の範囲も前提です。Cypher `Article` あるいは `Topic` ラベルを持つノードを削除します 今のようにSigakプロジェクション専用データベースを使用する条件では簡単ですが、別のサービスのグラフを組み合わせるには別々の namespace または削除範囲が必要です。

また、このトランザクションはNeo4j内の再構築範囲に相当します. PostgreSQL 書き込みと Neo4j 更新を一つの分散トランザクションに結びつけることはありません. オリジナルを保存してコピーを更新する間に、異なるタイミングのデータを見る可能性があります. 再構築回答 `rebuiltAt` 状態、数はそのプロセスを確認する情報であり、現時点での一貫性を保証するデバイスではありません。 [復興サービス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/search/graph/ArticleGraphProjectionRebuildService.kt) 回答に失敗を記録し、PostgreSQL オリジナルを修正しない。

## 詳細とグラフ関連の失敗の範囲を分けました。

公開スクリーンに貼り付けられたとき、既存の記事の回答にグラフフィールドを追加する方法もあったが、 `ArticleResponse` リスト・検索・詳細・関連記事の総合検索が共有されます. 詳細画面の補助情報のため、すべての使用場所の契約と検索コストを増やす代わりに、別々のAPIを作成しました。

```http
GET /api/articles/{id}
GET /api/articles/{id}/graph-context
```

別々のリクエストは、スクリーン上で関連する記事と関係の理由をIDに組み合わせる作業を残します。代わりに、グラフ回答が遅いか空いているにもかかわらず、本文を独立して表示します。フロントエンドは内部診断APIを直接呼び出さない。公開回答には関係の理由と共有テーマが含まれ、内部検索時間と関係のタイプがなくなります。 [公開デザインの比較](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-03-public-graph-aware-article-detail-design.md) 調べてみると、要求数が増加し、回答契約の保管の交換を確認できます。

[コンテキストサービス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/article/service/ArticlePublicGraphContextService.kt) PostgreSQL で公開可能な記事であるかどうかを確認する前に、記事がない場合 `404` 返します. 記事があるが、グラフノードがないか、グラフ検索でランタイムエラーが発生した場合、空の文脈を返します。

```json
{"articleId":4,"relatedArticleReasons":[],"topics":[]}
```

このテキストを表示し続けることができますが、公開回答だけを見ると関係がないかどうかの検索が失敗したかどうかを区別するのは難しいです 操作診断と説明 品質評価は別々の根拠が必要です 保存 `reason` この画面に現れたという事実は、その言葉が真実であることを保証するものではありません。

## 検証

2026-11-03 配置で 344 つのテストとチェック、検索・グラフツールの Node fixture 81 が通過しました. 偽依存性とテスト DB の契約検査、オペレーティング Neo4j 再構築または障害・修復を再実行した結果ではありません。

下の [2026-06-03 開発ロゴ](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-06-03-dev-log.md) この表の数字は過去の記録から取り出され、現在のコードの再検証と異なります。

| 当時確認 | 記録された結果と解釈範囲 |
| --- | --- |
| バックエンド検査 | グラフ焦点と完全なテスト/チェックの成功、限界と回復を確認 |
| 再構築とコントロール | 記事 26·テーマ 18·HAS\_TOPIC 36·RELATED\_TO 10,回答と保存数が一致する |
| 第4章 内側の文脈 | 関連記事1・5と保存された理由、文脈検索確認 |
| 公開ドア | 関係の理由返還・内部タイミングを除いて、公開回答範囲を確認 |
| 記事 999·0 | 404・400、それぞれ、存在とIDの確認 |
| Neo4j 停止 | 空っぽ関節の返還、障害の際の補助情報削減 |
| フロントエンド検査 | 6 ファイル・33 テストと lint/build 通過、当時のスクリーン回復確認 |

バックエンドで実行されたコマンドは次のとおり、この配置の全体検査とタイミングを区別します。

```bash
./gradlew test --tests 'com.sigak.search.graph.*'
./gradlew test
./gradlew check
```

手動更新 **2026-06-03 最初の実施政策** その後、収集自動化は、新しいストレージがあるかプロジェクション復元が必要な場合 Elasticsearch·Qdrant·Neo4j を更新するために拡張されました。 [コレクション自動サービス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/CollectionAutomationService.kt) では、最初の手動政策を現在の運用政策として説明することはできません。

作成プロセスでは、Codexで設計された文書、現在のコードと過去の検証記録に反対し、プロジェクトと文句を検討しました。この作成では、実際のNeo4j障害・修復、同時に更新、大規模な再構築は不検証です。関係の理由の人間のレビューまたはユーザーに与える効果も上記の煙で証明されていません。

## 再度説明する質問

オリジナルとコピーを共有するという言葉は、ストレージ名よりも回復ルートで説明する側面が明らかです. Neo4j を空けても PostgreSQL の記事との関係で再構築することができ、コピーのエラーがオリジナルの損失に分裂しないようにしなければなりません. 次の質問はその限界をチェックするために書くことができます。

- 関係の到着点も公開可能であるかどうかを確認しないと、どのような情報が取り出されるのでしょうか。
- 全体的な再建費用が上昇した場合、補給更新に移す基準は何ですか?
- 公開APIが空の文脈を返すとき、正常な関係の欠如と障害をどこで区別するのでしょうか。
- なぜ、文字列の存在と原因の正確さをどのように確認しますか?
