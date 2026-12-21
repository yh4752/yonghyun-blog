---
title: PostgreSQLを正本、Elasticsearchをプロジェクションとする理由
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Search
  - PostgreSQL
  - Elasticsearch
  - Architecture
summary: 検索インデックスをオリジナルのストレージのように書かずに、PostgreSQLで再生可能なプロジェクションストアに置かれた理由と実施の限界を整理します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-28-postgres-source-of-truth-elasticsearch-projection.md
relatedPosts:
  - sigak/2026-05-27-dev-log
  - sigak/2026-05-28-flyway-adoption
translationLocale: ja
translationSource: 54aece2cadc11d1a950d8432953e14659557c7770a040595b8a5ca97161f0deb
translationAnchors:
  - postgresql은-원본으로-elasticsearch는-projection으로-둔-이유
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

# PostgreSQL はオリジナルで、 Elasticsearch は Projection に置かれている理由

> 一行概要:Sigak は記事のオリジナルを Elasticsearch に残さず、PostgreSQL を source of truth として保ちました. Elasticsearch はキーワード検索のための再生可能なプロジェクションストアとしてのみ使用され、インデックスが壊れたりマッピングが変更されたりすると、オリジナルデータから再生することができました。

## 背景と問題

SigakはAIとソフトウェアニュースを収集し、概要、テーマ、関連記事を使用して検索/RAGストリームに拡張しようとするプロジェクトです。

```txt
PostgreSQL
-> Elasticsearch keyword index
-> Qdrant vector collection
-> Neo4j graph projection
```

ここで最も危険な選択肢は、すべてのストレージをオリジナルとして扱うことです。Elasticsearchにも記事 payloadがあり、Qdrantにも payloadがあり、PostgreSQLにも記事があるなら、データが豊富に見えるようですが、どのストレージが最終基準であるかは曖昧になります。

たとえば、検索インデックスのマッピングを変更したり、アナリストを調整したりすると、Elasticsearch インデックスを削除する必要がある状況を考えることができます. Elasticsearch がオリジナルである場合、データの損失のリスクがあります. 逆に、PostgreSQL がオリジナルであり、Elasticsearch がプロジェクションである場合、インデックスは削除され、再作成されます。

Sigakの目標は、多くの検索ストレージを貼り付けるのではなく、小さなMVPでも回復可能なデータストリームを説明するため、最初の検索インフラ作業の鍵は「Elasticsearchを貼った」ではなく、「Elasticsearchをどれだけ信頼できるか」でした。

## 選択と決断

| 選択 | こっち | 利点 | 限界 |
| --- | --- | --- | --- |
| Elasticsearch を記事ストレージとして使用する | 記事ドキュメントを Elasticsearch に挿入し、API もここで回答します。 | 検索・検索は簡単。 | オリジナル/インデックスの境界線が暗くなり、スケジュールを変更すると回復説明が困難 |
| PostgreSQL のみ使用 | キーワードフィルタリングもPostgreSQLで処理 | 救済はシンプル | キーワード/ベクター/グラフプロジェクションの拡張性を表示する困難 |
| PostgreSQL 真実の源 + Elasticsearch プロジェクション | PostgreSQL 記事に基づいて Elasticsearch インデックスを再生する | 復元可能で、Qdrant/Neo4jにも同じ原則が適用される | rebuild endpoint と同期限を別々に作成する必要があります。 |

シガクは3番目の方法を選びました。

```txt
PostgreSQL API-ready articles
-> ArticleSearchProjectionRebuildService
-> ElasticsearchArticleSearchProjectionIndexer
-> sigak-articles-v1
```

Elasticsearch は、速いキーワード候補者を作成するためのストレージです. 記事の最終状態、API-ready かどうかにかかわらず、現在の enrichment 基準は PostgreSQL に残ります。

## 実現

主な実現 `POST /api/internal/search-projections/articles/rebuild`これです。

`ArticleSearchProjectionRebuildService`一般記事 API と同様の基準で API-ready 記事を読みます。

```kotlin
val documents = articleService.getArticles(null)
    .map { article -> article.toProjectionDocument() }
articleSearchProjectionIndexer.replaceAll(documents)
```

ここで重要なのは、Raw Tableの入力が直接見るのではなく、rebuildの入力です。 `ArticleResponse`検索プロジェクションは、ユーザーが見ることができる記事基準から作成されます. まだ公開されていないか、現在のエリキテーションがない記事がインデックスに混合すると、公共の検索結果が揺れる可能性があるため。

`ElasticsearchArticleSearchProjectionIndexer`インデックスが存在するかどうかを確認し、そうでなければマッピングを作成して記事ドキュメントを保存します。

```txt
ensure index exists
-> create mapping if missing
-> PUT /sigak-articles-v1/_doc/{id}
```

最初のマッピングは必要なフィールドのみを指定しました。

- `title`, `summary`, `whyItMatters`●テキスト検索
- `topics`, `primaryCategory`, `eventType`: keyword 性格の検索/フィルター候補
- `importanceScore`, `relatedArticleIds`次にランキングとGraph-awareの流れを基礎とする。

MVP は最初は bulk API の代わりに article-specific PUT で始まりました. seed 記事の数は小さいので、まず検証する必要があるのは「PostgreSQL で読んで Elasticsearch で再生する」よりもパフォーマンスの流れでした。

## トレードオフ

Elasticsearch インデックスが壊れたり、マッピングが変わった場合でも PostgreSQL 記事に基づいて再作成できます。検索ストレージを source of truth と扱わないため、Qdrant と Neo4j も同じ原則で拡張することができます。

その代わりに複雑さが増加します. rebuild endpoint が必要であり、 article response と projection document の間の mapping を管理する必要があります. 検索インデックスが PostgreSQL より stale になる可能性があるという問題も発生します。

SigakはポートフォリオMVPであり、検索/RAGシステムの信頼性を説明するには、「検索ストレージが失敗したときにどのように回復するか」を説明する必要があります。

## 検証

この記事の作成セッションでは、テストと煙チェックを再実行しませんでした。 `topic-queue.md`Dev-Log で実証されたもの。

| 検証 | 記録された結果 |
| --- | --- |
| `POST /api/internal/search-projections/articles/rebuild` | 初期の煙 `indexedCount=5` 確認 |
| エラスティクス `_count` | 初期の煙 `count=5` 確認 |
| デモ・フロウ Local Demo Flow | コレクション以降の API-ready 記事が 6 件に増加した状態で Elasticsearch rebuild `indexedCount=6`, `_count=6` 確認 |

初期の検証はプロジェクション再構築自体が動作しているかどうかを確認することに焦点を当て、その後のデモストリームではコレクションに増加した6つの記事が同じ原則で再色化されているかどうかを確認しました。

## わたしが理解したもの

Source of truth と Projection Store の違いは、「データがどこにあるか」ではなく、「どこに基づいて回復できるか」の問題です。

Elasticsearchにも記事のように見えるドキュメントがありますが、Sigakではそのドキュメントはオリジナルではありませんが、検索のために変換されたコピーです。この限界を維持すると、検索ストレージを過剰に削除して再構築し、Public APIの応答基準もPostgreSQLに固定することができます。

## AIと検査の境界線

この記事は `topic-queue.md`コードクスは文書の構造化と設計を担当し、検証事実は既存文書に記録されたコマンドと結果のみを使用した。この文書作成セッションでは、バックエンドテストやドッカーの煙を再実行しなかった。

## コードを再度見る

- `backend/src/main/kotlin/com/sigak/search/projection/ArticleSearchProjectionRebuildService.kt`
  - PostgreSQL API-ready 記事をプロジェクションドキュメントに変換する。
- `backend/src/main/kotlin/com/sigak/search/projection/ElasticsearchArticleSearchProjectionIndexer.kt`
  - Elasticsearch インデックスを作成し、ドキュメントを保存する責任があります。
- `backend/src/main/kotlin/com/sigak/search/config/SearchInfrastructureProperties.kt`
  - インデックス名とその後のQdrant/Neo4j設定まで同じ検索インフラストラクチャ設定で接続します。
- `infra/docker-compose.yml`
  - PostgreSQL、Elasticsearch、Qdrant、Neo4jをローカルプロジェクション実験環境として提供します。

## インタビュー質問

1. Elasticsearch を真実の源として使わないのはなぜですか?
2. プロジェクションストアが壊れた場合、再構築の可能性は何を意味しますか?
3. API-ready 記事をインデックスする理由は何ですか?
4. 初期実施で Elasticsearch bulk API を使用しない理由は何ですか?
5. Elasticsearch mapping が変更された場合、どのような順序で回復できますか?
6. Qdrant と Neo4j も同じプロジェクションストアの原則をどのように適用できますか?
7. プロジェクションストアがステールされる可能性があるトレードオフをどのように観察または緩和できますか?
