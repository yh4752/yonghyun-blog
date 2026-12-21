---
title: RAG評価でチャンクより先に決めた根拠
date: 2026-11-03
type: research
project: sigak
tags:
  - RAG
  - Evaluation
  - Search
  - Testing
  - Architecture
summary: 短いニュースの代わりに公開オペレーティングドキュメントを評価コルプスとして選択し、チャンクと独立したベース・質問カップル・個人レビューゲートを作成した理由を説明します。70
  fixture と3query smokeが保証する範囲も区別します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-ops-document-rag-evaluation.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: ja
translationSource: 1895d9b8e58f81043913c676e891e474cde0e47dc8bac1b3187ca5b441c0f909
translationAnchors:
  - rag-평가에서-chunk보다-먼저-고정한-근거
  - 짧은-뉴스를-나누면-무엇을-비교하게-될까
  - corpus는-비교하고-싶은-차이가-드러나는-쪽으로-골랐다
  - 정답은-chunk-id가-아니라-원문-위치에-둔다
  - 질문-60개를-독립된-정보-요구-60개로-세지-않는다
  - 실패와-사람-검토를-점수-바깥으로-숨기지-않는다
  - 검증
  - 코드에서-다시-볼-지점
  - 다시-설명할-질문
---

# RAGの評価では、chunkより先に固定ベース

> オペレーティングドキュメントのどの部分が正しい答えをサポートしているかを最初に固定し、その上にチャンキングと検索方法を比較する準備をしました。

## 短いニュースで何を比較するか。

Sigakはテクニカル記事を収集し、検索・概要を提供するサービスです 記事検索のためのカタログと評価ツールはすでに存在していますが、長い文書を共有して検索・回答するRAG実験には別の入力が必要でした。

2026年6月のデザインに記録された既存の41記事カタログは、タイトル・概要・重要な理由で合計して記事ごとに平均約377文字だった。ほとんどが1つのチャンクに入ると、 fixed-size と heading-aware chunking を貼り付けても、文書の境界を分ける効果はほとんど明らかにならない。この数字は当時の設計資料の観察であり、現在のサービス記事の長さを再測定した値ではない。 [当時の問題](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-20-ops-rag-evaluation-harness-design.md)

検索機を比較する前に解決すべき質問があります。 **お互いに切り落とされた文書を何の基準で公平に評価するか?** 小さなRAGの評価を開始するとき、Corpus、ゴールド証拠、質問デザインを一緒に検討する例です。

## コルプスは、比較したい方向の違いを明らかにした。

| 選択 | 利点 | この実験に残る問題 |
| --- | --- | --- |
| 古いカタログ | 記事検索評価とデータの再利用 | 短く、チャンクの限界の効果を見るのは難しい。 |
| 外部公開ロボットマニュアル | 長い手続き・テーブル・アラーム | ライセンス、PDFパッシング、正解レビューの範囲が増加 |
| Sigak 公開オペレーティングドキュメント | heading・コマンド・障害反応をオリジナルと共に検討する | マークダウンの中心とプロジェクトの用語に浸透 |

実行方法、API契約、プロジェクション再構築、Fallbackなどの複数のセクションに分散した情報を質問として作成することができた。外部文書を追加するコストを減らす代わりに、この結果を他のドメインやPDFのプロセッサパフォーマンスに一般化しない制限を受け入れました。 [選択と決断](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-20-ops-rag-evaluation-harness-design.md)

実現 `experiments/rag-evaluation/` 独立したPythonパッケージに置かれています. README、デモストリーム、APIの仕様などを含む7つの公開文書のみを読み、既存のFastAPI embeddingの限界を再利用します. 製品の記事検索 API または Elasticsearch·Qdrant インデックスを chunk ユニットに変更しない。 [実行準備コード](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

## 正しい答えはchunk IDではなく、オリジナルの位置に置く

Fixed-size は、トークンの数に基づいてカットされ、heading-aware は、文字・コードブロックを考慮し、2つの方法は chunk の数と限界が異なります。

そのため、ゴールド証拠にオリジナルの位置と引用を保存しました。

```txt
documentPath + headingPath + quote + quoteSha256 + evidenceId
                 ↓
각 chunking 결과에 근거를 다시 매핑
```

オリジナル検証は、引用の規格化された空白とハッシュを確認した後、指定された文書・ヘディングにその引用があるかどうかをチェックします.文書が変更され、古い引用が消えると評価が中止されます.しかし、単に文字列が存在する自動検査によって、その引用が正しい答えを十分にサポートしていると判断しません。 [データセット・マッサージ検証](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py)

同じコマンドが「正常実行」セクションと「障害回復」セクションで繰り返されることを仮定します. Fixed window が 2 つのタイトルを追加すると問題が発生します. chunk にコマンドがあり、ヘッドリストに障害回復があるためだけでは、間違ったセクションの句を正しい答えとして認めることができます。

現時点では、本物のヘッドセットを `sourceSections` 同様の文書を書くとき、同じ文書を書くとき **同じヘッティングパーツに正確な引用があるかどうか** ヘッディングリストと本文全体を別々に検証するのではなく、このケースは異なる分割方法の点数を調べるために必要な実施でした。 [Chunk 生成とマッピング](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/chunking.py)

## 60件の質問を60件の独立情報要求に割り当てない。

オペレーティングドキュメントには多くのAPI名と設定名があります. 質問もその単語を同じように書くとBM25に有益な構成になる可能性があります. 準備されたデータセットは24回答able intentごとに lexical 質問と semantic paraphrase を 1 つ付けています. 2 つの質問は正しい答えと根拠を共有しています. ここでは unanswerable 12 を加えて合計 60 件を構成し、 semantic 質問のうち cross-lingual 項目は 16 件です。 [データセットと作成意図](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/README.md)

表現は他の2つの質問も同じ情報の要件を共有します. 2つは独立したサンプルのように分割比較の確実性を補完することができます. 実施は質問ごとにポイントの違いを intentごとに結びつけ、その後 intent 単位で 10,000 回 bootstrap します. 全体平均だけでなく lexical·semantic·cross-lingual·質問タイプスライスも残します. 偏見を見るためのツールは準備ができていますが、プロジェクトの自然性とバランスはまだ確認されていません。 [指標実現](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py), [ランナーのスライス](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

指標名も正義と共に読むべきです。この実験 `Recall@5` 関連する chunk が検索されたかどうかの any-hit 割合です. 全体の gold evidence をどれだけ見つけたか `evidenceCoverageAt5` 必要な理由が2つである場合に1つだけ検索する場合でも、電子は1、後者は0.5になる可能性があります. Chunk 複数によって異なる分割と原始基の分割を区別する契約です。 [レコード・証拠カバー](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py)

## 失敗と人の見直しは、ポイントを外に隠さない。

現在実施されている組み合わせは fixed/heading × BM25/dense/hybrid の 6 つです。 Embedding 呼び出しが失敗した場合、 dense と hybrid が実行されない場合は実行します。 `FAILED` 回答可能な質問のスコアは0で平均を含み、失敗行を除いて成功した質問のみを計算し、結果が良く見えるのを防ぐ。 Unanswerableは実行結果に残されますがランキング平均では排除されます。 [実行・編集コード](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

人のレビューが終わらない場合は、完全なリトリーバルを中止します。 `REVIEWED` これで `naturalnessReview=NATURAL` 実行される。 `--allow-draft` データセットの構造・起源を確認するコマンドのオプションであり、完全なリトリーバルの回転オプションではありません。 **60 すべての DRAFT, 人 レビュー 0** すべて。 `NATURAL` フィールドだけを見て、人の検査が終わったと読むべきではない。 [検証条件](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py), [CLI 境界線](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/cli.py)

この評価パッケージの reranker·生成器·LLM judge·回答カリブレーションは未定です。 `run` コマンドもチェックポイントBの不履行を通知し、失敗する。モデル設定値または8つの組み合わせを確認する機能があるという事実とその組み合わせが実際に実行できるという事実が区別された。 [現在の範囲と継続計画](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/README.md)

## 検証

2026-11-03 配置では、評価パッケージの既存の fixture 70 が通過され、これは基礎マッピング・実施・編集契約の検査であり、人検査または全体の multilingual・生産・judge 実験を新しく実行したものではありません。

下の結果 **2026-10-10 開発ログに残された過去の実行記録** コード・データセット・レコードを読み、対照しました. 下の表は当時の実行と観測です。 [当時の検証記録](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-10-dev-log.md)

| 過去実施 | 記録された結果 | 保証範囲 |
| --- | --- | --- |
| 評価パッケージ `.venv/bin/python -m pytest` | 70 過ぎ去った | Fixture ベース マッピング・実行・編集ルール |
| `validate-dataset --allow-draft` | 24 意図, 48 回答可能, 12 未回答可能, レビュー 0 | 救出・源ベース自動検証 |
| `prepare-review` | 60件の検査文書を作成 | 人が調べる準備 |
| デターミニスト `evaluate-retrieval --smoke` | 3-query, 18-run, 実行失敗 0 | HTTP 接続と Artifact 作成 |
| `build-report` | レポート作成、限界文書確認 | 同じ run の結果を読み、レポートに変換する |

当時 smoke は dirty snapshot と hash に基づく deterministic embedding を使用しました. 意味検索の品質、 chunking スイッチ、 latency の改善を証明しません. 現在の runner も full 評価で deterministic embedding を拒否し、レポートには 6 つの baseline と 生成 評価の不完全な範囲を示しています。 [ランナー](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py), [レポート限定](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/report.py)

無検証は、全60Query multilingual retrieval、rerankingを含む8つの組み合わせ、生成答えの正確性・忠誠性・拒否の正確性、裁判官と人判断の一致性です。

## コードで再度見る

| ファイル | 再確認の判断 |
| --- | --- |
| [データ・パイ](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py) | 質問 pair の 正しい 答え ・ 合致, 人 レビュー, オリジナル quote 検査 |
| [トップ \> パイ](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/chunking.py) | Fixed window が heading を押すときの基礎を誤って認めない条件 |
| [メトリック.py](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py) | Any-hit Recall と evidence coverage, intent ボットストラップ |
| [トップ \> ピ](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py) | 失敗した質問の 0 ポイント処理と corpus·dataset·設定 snapshot |

## 再度説明する質問

1. ニュースカタログを同じように使用すると、チャンキング比較の違いは何が難しいですか?
2. Chunk ID を正しい回答として保存する方法と evidence span を保存する方法の維持コストはどのように異なりますか?
3. 同じ引用が隣のヘッディングで繰り返されるとき `sourceSections` 必要な理由は何ですか?
4. Lexical·semantic pair を独立したサンプルとして扱うと、どのような判断が過剰になるのでしょうか。
5. オリジナル引用自動検査を通過した場合、なぜ人間が正しい答えと回答性を見る必要があるのか?
6. 70 fixture と 18-run smoke に基づいて言えない品質主張は何ですか?

この記事は、デザイン・実装・過去の実行記録をコードックスと対照的に作成しました. ユーザーの個々の理解やレビューが終わったという代わりに説明されていません. 上記の質問の答えは、実際の根拠を読み説明するプロセスで確認される項目として残します。
