---
title: GitHub Actionsのランタイム警告をCIログから解消する
date: 2026-06-03
type: debugging
project: yonghyun-blog
tags:
  - Infra
  - Testing
  - Debugging
  - Documentation
summary: GitHub Actions の Node.js 20 アクション アラームを原因によって確認し、checout/setup-node
  バージョンを v6 にアップして、PR と main CI ログでアラームが消えたかどうかを確認した記録です。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-06-03-github-actions-runtime-warning.md
relatedPosts:
  - yonghyun-blog/2026-05-31-ci-cd-github-actions-vercel
translationLocale: ja
translationSource: 866557e191dc4d3eeb3c296722457403a5afed985917f90dd7c05dcd9fbe599e
translationAnchors:
  - 문제
  - 원인-확인
  - 첫-번째-시도-v5
  - 결정-v6로-올리기
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
  - 다음-단계
---

> 一行概要: CI が通過した後も、ログに残るランタイム警告は単に置いておらず、どのアクションがどの Node ランタイムで実行されるかを確認し、公式アクションバージョンをアップして、警告が消えたかどうかをログ検索で確認しました。

## 問題

ブログ構造リファクトリングをPRにアップしてメインに合併した後、GitHub Actionsは成功しました Vercel配布も成功しました。

しかし、メイン・CI・ローグにはそのような警告が残っている。

```txt
Node.js 20 actions are deprecated.
The following actions are running on Node.js 20 and may not work as expected:
actions/checkout@v4, actions/setup-node@v4.
```

テストが失敗したわけではありませんが、CIログに警告が残っている状態を続けることを望んでいませんでしたが、特にこのブログはCI/CDを学び、オペレーティングレコードとして残すプロジェクトです。検証自動化は「グリーン」ですが見るのではなく、グリーンでも将来に壊れる可能性のある信号を記録して削除するのがより適切だと考えました。

## 原因確認

まずは現在のワークフローを確認します。

```yaml
- name: Checkout
  uses: actions/checkout@v4

- name: Setup Node
  uses: actions/setup-node@v4
  with:
    node-version: ${{ matrix.node }}
    cache: npm
```

問題は、プロジェクトがNode 20を使用しているという意味ではありませんでした。 `22.x` マトリックスで実行され、警告の核心は `actions/checkout@v4`, `actions/setup-node@v4` GitHub アクション自体が Node 20 を内部実行タイムとして使用しているという点でした。

解決すべき点は、 `node-version: 22.x` Workflow で使われているアクションバージョンです。

オフィシャルストアを確認 `actions/checkout` そして、 `actions/setup-node` すべての最新のメジャーバージョンがあり、最新のバージョンはNode 24ベースのアクションランタイムにアップされました。

- `actions/checkout`: <https://github.com/actions/checkout>
- `actions/setup-node`: <https://github.com/actions/setup-node>

## 最初の試み:v5

最初は、警告に直面した。 `@v4` を `@v5` アップしました。

```yaml
- name: Checkout
  uses: actions/checkout@v5

- name: Setup Node
  uses: actions/setup-node@v5
```

PR `#12` CIは通過しました Vercel preview も成功しましたが job log をダウンロードして検索しました。 `Node.js 20 actions are deprecated` 警告は消えたが、別の警告が見えた。

```txt
(node:2204) [DEP0040] DeprecationWarning: The `punycode` module is deprecated.
```

この時点で重要なのは、「v4の警告が消えたので終わった」という判断をしないことだったが、最初の問題はNode 20のアクション警告であったが、目標はCIのログをより清潔にすることだった。 `setup-node@v5` 新しいデプレッカーション警告を残した場合でも、メインに置くよりも1ステップ以上確認するのが正しい。

## 決断:v6にアップします。

公式文書とリリースを再確認 `actions/setup-node` 現在は `v6` まで上にいた。 `actions/checkout` また、 `v6` だから、同じPR内で2つのアクションをすべて `v6` 調整した。

最終ワークフローの変更は2行です。

```yaml
- name: Checkout
  uses: actions/checkout@v6

- name: Setup Node
  uses: actions/setup-node@v6
```

この変更は、CIコマンドの意味を変えることはありません. 同じ順序で実行されます。

```bash
npm ci
npm run validate:posts
npm test
npm run build
```

変更は、これらのコマンドを実行する前にリポジトリチェックアウトとノードのインストールを担当するGitHubの公式アクションのメインバージョンです。

## トレードオフ

公式アクションメジャーバージョンをアップロードすると、アラームを削除し、将来のGitHubアクションのランタイムの変更に適応することができます。代わりにメジャーアップデートなので、内部の動作が少し変わる可能性がありますので、単にワークフローファイルを修正するだけでなく、PR CI、Vercel preview、メインCIログまで確認しました。

別の選択肢は Dependabot または Renovate です。 `actions/*` バージョンアップデートを自動化することにしましたが、まだ行動依存性が少なく、警告がなぜ現れたのかを直接理解するのにより重要な時期でしたので、今回は手動で原因を確認し、更新し、自動化は次の改善候補者として残されました。

## 検証

ローカルでは、ワークフロウファイルの変更がサイトビルドを壊さないことを確認しました。

| 検証 | 結果 |
| --- | --- |
| `npm test` | 18件のテスト |
| `npm run validate:posts` | 21件の検証 |
| `git diff --check` | ホワイトスペース問題なし |
| `npm run build` | アストロチェック 0 エラー、30 ページ構築 |

PRでは実際のGitHubアクションとVercelプレビューを確認しました。

| 確認対象 | 結果 |
| --- | --- |
| PR `#12` | mergeable, checks 通過 |
| PR 走る `26875951567` | `Node 22.x checks` 通行 |
| プレビュー Vercel Preview | 配布成功 |
| PR CI ロゴ検索 | `deprecated`, `Node.js 20`, `punycode` 検索結果 0 |

その後、PRを squash merge で main に反映し、メインにも再確認しました。

| 確認対象 | 結果 |
| --- | --- |
| 主な合併 | `ef6ef6b` |
| 主な走り `26876013991` | `Node 22.x checks` 通行 |
| Vercel 生産 | 配布成功 |
| メイン CI ロゴ検索 | `deprecated`, `Node.js 20`, `punycode` 検索結果 0 |

実際のロゴ検索はこんな感じでした。

```bash
gh run view 26876013991 --repo yh4752/yonghyun-blog --log > /tmp/yonghyun-ci-run-26876013991.log
rg -n "deprecated|Deprecated|Node\\.js 20|punycode" /tmp/yonghyun-ci-run-26876013991.log
```

検索結果が空っぽだったので、チェックが過ぎ去っただけでなく、問題として見た警告フレーズが実際のログから消えたことを確認することができました。

## わたしが理解したこと

この作業から学んだことは、CIの「実行ノードバージョン」と「アクション自体の実行タイムバージョン」が異なっているということです。

初めに `node-version: 22.x` ノード20の警告は奇妙に聞こえるかもしれませんが、GitHub Actions のワークフローには2種類のノードが混ざっています。

- プロジェクトコマンドを実行するノード: `actions/setup-node` 設置 `22.x`
- GitHub アクションを実行するノード: `actions/checkout`, `actions/setup-node` パッケージは正確なランタイム

この警告は2番目の問題だったので、プロジェクトのノードマトリックスを変更するのではなく、公式アクションメジャーバージョンをアップロードする方法で解決しました。

もう一つの学んだ点は、「警告1を取り除く変更」も、検証の目標を明確に捉えるべきであるということです。 `v5` いつもの警告が消えてしまいましたが、 `punycode` 警告が新しくなったので、チェックを通過しているかどうかだけ見ずに、実際のログをダウンロードして警告キーワードを検索しました。この方法は「本当に警告が消えた」と言えるはずです。

## コデックスに渡されたものと、私が検討したもの

コードクスに任命されたのは、ワークフローの変更、ローカル検証、PR生成、CI watch、ログ検索、 merge後のメイン再検証でした。

見直すべき基準は次のとおりです。

- この警告は、プロジェクトノードバージョンの問題か、GitHub アクションの実行時間の問題かを区別していますか?
- 公式アクションバージョンアップデートは、CIコマンドの意味を変えていませんか?
- `v5` 新たな警告をあきらめていませんか?
- PRとメインの両側で実際のロゴを検索しましたか?

この基準を残すと、次にGitHub Actionsの警告が再び現れると、「成功したので無視する」ではなく「どの層から出たか」を見ることができます。

## コードで再度見る

| ファイルまたは記録 | また見る質問 |
| --- | --- |
| `.github/workflows/ci.yml` | checkout/setup-node アクションバージョンと Node matrix はそれぞれどのような責任を負いますか? |
| PR `#12` | 警告削除の変更はどのような検証に基づいて合併しましたか? |
| 走る `26875951567` | PR段階で警告キーワードが消えた? |
| 走る `26876013991` | メイン・ミュージアムの後も同じ結果が続くのか? |

## インタビューで説明できる質問

- `node-version: 22.x` Node.js 20 アクションアラームが表示される理由は?
- GitHub アクションでプロジェクト実行ノードとアクション自体の実行時間はどのように異なりますか?
- なぜ `actions/checkout` そして、 `actions/setup-node` 同時に上昇した?
- `v5` 最初の警告が消えていても合わない理由は何ですか?
- CIチェック通過とCIログ警告削除はどのように異なる検証ですか?
- PR ステップと main merge の両側でログ検索をした理由は何ですか?
- Dependabot/Renovate の導入をこの変更から延期した理由は何ですか?

## 次のステップ

今回は既存の警告を取り除くことに焦点を当て、次の2つの改善点が見られる。

- GitHub アクションで新しいデプレッカーション警告が発生したときに自動的に検出されるかどうかを決定する
- `actions/*` メジャーバージョンアップデートを手動で確認するか、Dependabot/Renovateなどのツールで管理するかどうかを設定します。

現在の段階では手動確認で十分ですが、CIログもコードのような運用対象であるという感覚を継続しなければなりません。
