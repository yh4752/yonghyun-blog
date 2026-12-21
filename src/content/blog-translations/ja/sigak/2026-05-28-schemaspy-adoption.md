---
title: SchemaSpyの導入：DB構造を自動で文書化する
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Database
  - SchemaSpy
  - Documentation
  - Infra
summary: SchemaSpy は、Docker Compose tools profile の単一のツールで、Db 構造を再生可能に文書化した理由を説明します。
featured: true
draft: false
canonicalProjectPath: docs/blog/2026-05-28-schemaspy-adoption.md
relatedPosts:
  - sigak/2026-05-28-dev-log
  - sigak/2026-05-28-flyway-adoption
translationLocale: ja
translationSource: df84f0e5a4ca4e4ac8ffc82b054b2a6a7c9ea0fb83b51836bc7582f4a2e5f0ed
translationAnchors:
  - schemaspy-도입기-db-구조를-자동-문서화하는-개발-환경-만들기
  - 요약
  - 문제-정의
  - schemaspy가-없었다면-어떤-일이-생길까
  - 선택한-방식
  - 왜-compose-profile을-사용했나
  - run---rm을-사용한-이유
  - 트레이드오프
  - schemaspy가-해결하는-것
  - schemaspy가-해결하지-않는-것
  - 사용-전후-비교
  - docker-초심자를-위한-문서화
  - 검증
  - 앞으로의-개선
---

# SchemaSpy 導入: DB 構造を自動的に文書化する開発環境を作成する

## 合計

SigakはPostgreSQLを真実の源として置き、Elasticsearch、Qdrant、Neo4jをプロジェクションストアに拡張する構造に向けています.この構造ではDBスケジュールを迅速に理解する能力が重要です.どのテーブルがオリジナルであり、どのような関係がグラフエージになることができるかを確認する必要があります。

したがって、Sigak は SchemaSpy を導入し、PostgreSQL スケジュールを HTML ERD で作成することを可能にしました。

```txt
PostgreSQL
-> SchemaSpy
-> HTML ERD
-> 개발자와 포트폴리오 독자가 함께 볼 수 있는 DB 문서
```

重要な点は、SchemaSpy が実行サービスとして使われていないということです。 `tools` プロフィールに接続し、必要に応じて単回容器で実行します。

## 問題正義

DBeaverやDataGripのようなGUIツールを使用すると、テーブルやデータを迅速に確認できますが、個人ローカルツールはプロジェクトの一部ではありません。

シガクでは、次の条件を満たす方法が必要だった。

- ストレージを受け取った人は、同じ方法でDB文書を作成することができるはずです。
- 基本的な地元開発環境を重くすることはできません。
- 作成された文書は、PostgreSQL の実際のスケジュールに基づいて作成される必要があります。
- ERDはポートフォリオ説明データとして使用できるはずです。

この条件のせいで、単に「DBeaver を書く」で終わるのではなく、プロジェクト内で再生可能な SchemaSpy ワークフローを追加しました。

## SchemaSpyがなかったらどうなるの?

SchemaSpy なしでも DB の構造を見ることができます. たとえば、開発者は DBeaver でテーブルを開くか、README で Mermaid ERD を手で描くことができます。

```md
articles --> article_topics
articles --> article_enrichments
articles --> article_relations
```

この方法は最初は十分に見えるが、スケジュールが変わり始めると問題が生じる。

```txt
V1: articles, article_topics, article_relations 생성
V2: article_enrichments에 is_current 추가
V3: current enrichment partial unique index 추가
문서: 예전 ERD 그대로 유지
```

この文書を見ている人は、 `article_enrichments`いくつかの犬が存在する可能性があるという事実は、 `is_current = true`検索 API を作成する際には現在の enrichment だけを書く必要がありますが、古い enrichment まで同様に色づけられるバグが発生する可能性があります。

もう一つは、グラフプロジェクションの設計です。 `article_relations`ソースとターゲット `articles`見る自己関連テーブル。

```txt
articles.id
<- article_relations.source_article_id
<- article_relations.target_article_id
```

この文書でこの関係を失った場合、Neo4j プロジェクションを設計するとき `Article - RELATED_TO -> Article` 構造ではなく、別々の関係ノードのように過剰にモデリングすることができるが、逆にSchemaSpyは実際の外国キーに基づいて関係を示すので、この構造を迅速に確認できる。

## 選択した方法

`infra/docker-compose.yml`で、 `db-schema` サービスを追加。

```yaml
db-schema:
  image: schemaspy/schemaspy:6.2.4
  platform: linux/amd64
  profiles:
    - tools
  depends_on:
    postgres:
      condition: service_healthy
```

このサービスは基本コンポーネント実行に含まれていません。

```bash
docker compose -f infra/docker-compose.yml up -d
```

DBドキュメントが必要な場合にのみ明示的に実行します。

```bash
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
```

生成結果は次のルートに保存されます。

```txt
outputs/db-schema/index.html
```

`outputs/`それは地元の出力なので、Gitにコミットしていません。代わりにREADMEで実行方法を残して誰でも再生できるようにしました。

## なぜコンポーネントプロフィールを使ったのか?

SchemaSpy はアプリケーションの実行時間に必要なサービスではありません. PostgreSQL または Elasticsearch のようなインフラストラクチャが継続的に流れ続けなければならないのではなく、DB ドキュメントを作成するときにのみ必要なツールです。

基本的なコンポーネントの実行に含まれている場合、毎日開発する際に不必要なコンテナが1つ増加しますが、それは小さなコストのように見えますが、地元の開発環境では「何がなぜ飛んでいるのか」が明確であることが重要です。

Compose プロフィールを使用すると、サービスの性質を分離することができます。

```txt
기본 서비스: 애플리케이션 실행에 필요
tools profile: 개발 보조 작업에만 필요
```

SchemaSpyは後者に属する。

## `run --rm`使った理由

SchemaSpyを実行するコマンドは次のとおりです。

```bash
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
```

ここから `run`サービスを一時的な作業として実行します。 `--rm`作業終了後、コンテナを自動的に削除します。

この方法の利点は明らかです。

- SchemaSpy コンテナを別々に引き出す必要はありません。
- PostgreSQL が起動して文書を再生できるだけです。
- 実行後 `docker compose ps`不必要なコンテナは残っていません。

道具が必要とされるときに現れ、終わったら消えていくのが良い。

## トレードオフ

### SchemaSpyが解決する

SchemaSpy は DB 構造を HTML ドキュメントに残すために強力です。

- テーブルリスト
- コラム情報
- 外国キー関係
- インデックスと制限
- ERD イメージ
- 入力/削除命令

この情報は、新しい機能を作成する前にスケジュールを見るのに役立ちますが、特にSigakのような記事中心の関係型モデルをグラフプロジェクションに拡大したいプロジェクトでは、関係を迅速に見ることが重要です。

### SchemaSpyが解決しないこと

SchemaSpy はリアルタイムの DB ブラウジングツールではありません. データを直接変更したり、一時的な SQL を頻繁に実行したりするには、DBeaver、IntelliJ Database タブ、DataGrip などのツールがより便利です。

したがって、Sigakの結論は「SchemaSpyだけを書く」ではない。

```txt
실시간 탐색: DBeaver / IntelliJ Database / DataGrip
공식 문서화: SchemaSpy
```

役割を分離すると、ツールの選択がより明確になります。

## 使用後の比較

SchemaSpy なしで進むと、DB ドキュメンタリー化は一般的に人間の手動作業になります。

```txt
SchemaSpy 없이 진행
1. DBeaver나 IntelliJ에서 현재 DB 확인
2. 필요한 관계를 사람이 README에 정리
3. migration이 바뀌면 문서도 직접 수정
4. 문서가 최신 schema와 같은지 매번 의심
```

この方法は小さなプロジェクトでは大丈夫ですが、Sigakのような検索プロジェクションとグラフプロジェクションがDB構造に依存しているプロジェクトでは、文書が古くなる瞬間、デザイン判断も震えています。

SchemaSpy を使用すると、文書の基準ではなく、実際の DB スケジュールになります。

```txt
SchemaSpy 사용
1. PostgreSQL 실행
2. SchemaSpy가 실제 schema introspection
3. HTML ERD 자동 생성
4. migration 변경 후 같은 명령으로 재생성
```

この違いは、特にオンボードやポートフォリオの説明において重要である「このプロジェクトのDB構造はそうだ」と言うと、手動で描かれた画像ではなく、実行可能なコマンドで作成された結果を示すことができるからです。

## Docker初心者向けのドキュメンタリー

SchemaSpy を追加して、インフラ README に Docker コマンド チットシートも整理しました。

文書には次の命令が含まれています。

- `up -d`バックグラウンド実行
- `ps`状態確認
- `logs -f`ロックを見る
- `restart`特定サービスの再起動
- `stop`特定サービスの停止
- `down`全インフラ停止
- `down -v`総量を含む初期化

特に `down`そして、 `down -v`Docker を最初に使用するときの最も危険なエラーの一つは、ボリューム削除です。 `down -v`PostgreSQL、Elasticsearch、Qdrant、Neo4jのローカルデータを削除することができるので、「実際のスタートアップ時にのみ」使用する必要があります。

## 検証

次のコマンドで Compose 設定と SchemaSpy を実行することを確認しました。

```bash
docker compose -f infra/docker-compose.yml --profile tools config
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
test -f outputs/db-schema/index.html
git diff --check
```

SchemaSpy 実行結果 `outputs/db-schema/index.html`PostgreSQL 16 カタログ検索と Graphviz ラベルに関する警告がいくつか出てきましたが、コマンドは exit code です。 `0`終了し、HTML出力が生成され、READMEはこの警告が致命的な失敗ではないという点を残した。

## 将来の改善

SchemaSpy の導入は DB 文書化の出発点であり、次の段階では以下のことを考慮することができます。

- README で ERD を生成する結果を示す画像のサンプル接続
- メインテーブルの説明をスタードキュメントにアップします。
- Neo4j グラフプロジェクションデザインと相対スケジュールを比較する
- CIまたはローカルスクリプトで schema documentation を作成するコマンドのシンプル化
- migration 変更時に ERD 再生性チェックリストを追加

DB 構造を文書化することは機能開発よりも少ないが、チームとポートフォリオの読者がシステムを理解するスピードを大幅に高める。Sigak では、この作業は検索/RAG 拡張の基礎文書化として見られる。
