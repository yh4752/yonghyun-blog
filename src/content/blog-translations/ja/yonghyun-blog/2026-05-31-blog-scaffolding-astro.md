---
title: 5月31日 開発ログ：ブログの土台を作り、Astroを選ぶ
date: 2026-05-31
type: dev-log
project: yonghyun-blog
tags:
  - Astro
  - Architecture
  - Documentation
summary: ポートフォリオブログの最初のスカポルディングを捕まえると、アストロを選択した理由とプロジェクトスラグ基準でURLを設計し、プロジェクト認証の流れまで整理されたプロセスを記録します。
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-blog-scaffolding-astro.md
relatedPosts:
  - yonghyun-blog/2026-05-31-발행본을-직접-고치지-않는-블로그-만들기
translationLocale: ja
translationSource: 7b94352da65425206e501ac5987dd428a5cde8ca3a76e06dd439bb42ad9bdaba
translationAnchors:
  - 2026-05-31-개발-로그-블로그-스캐폴딩과-astro-선택
  - 요약
  - 오늘-완료한-일
  - 설계-고민--결정
  - 왜-astro인가
  - 왜-url에-프로젝트-slug를-넣었나
  - 트레이드오프
  - 검증
  - 다음-단계
---

# 2026-05-31 開発ログ:ブログスカポルディングとアストロの選択

## 合計

ポートフォリオとテクノロジーのブログの最初の骨を構築しました 静的なサイト生成器でAstroを選択し、URLを書く `/blog/[project]/[slug]` これらの2つの決定は「複数のプロジェクトの dev-log を一つのブログで公開する」という目標から始まりました。

## 今日完成した仕事

- アストロベースのブログプロジェクトをスカポルディングしました。 `astro.config.mjs`, `src/` レイアウト・コンポーネント)
- コンテンツ・コレクション・スキーマ( `src/content.config.ts`)
- プロジェクトスラッグを含む構造として設計された文字URL。 `src/pages/blog/[project]/[slug].astro`)
- プロジェクトメタデータと文字源の設定を分離しました。 `src/data/projects.json`, `posts.config.yml`)

## デザイン・決断

### なぜアストロ

選択肢は大きく3つでした:直接作られたマークダウンレンダー、Next.jsのようなフルスタックReactフレームワーク、およびAstroのようなコンテンツが優先的に静的生成器です。

このブログの本質は「マークダウン・テキストを速く、読みやすく発行すること」です。ダイナミックな機能はほとんどありませんので、Reactアプリ全体を引き寄せるNext.jsは過剰です。逆に直接レンダーを作ることは、コンテンツコレクション、フロントマッター検証、シンタックスハイライトングなどのすべてを再編する必要があるため、非効率的です。

Astro はこの中間を正確に調べました. 基本は静的 HTML と文字のストライキサイトに軽く、 content collection で frontmatter をスキマとして検証することができ、必要に応じてのみ構成要素に JavaScript を混ぜることができます(island) このブログの優先順位に合った「文字はまず、インタラクションは後です」。

### なぜURLにプロジェクトスラッグを入力したのか

URL を書く `/blog/[slug]` 行かない `/blog/[project]/[slug]` 捕まえた。

このブログは単一のプロジェクトの記事を含むのではなく、Sigak、Yonghyun-blogなど複数のプロジェクトの記事を収集します。プロジェクトスラグをURLに置かない場合は、異なるプロジェクトで同じ日付の dev-log( `2026-05-31-dev-log` プロジェクトをルートに置くと、この衝突は元々消え、プロジェクトごとに文字リストと関連する文字の結びつきも自然に作られます。

## トレードオフ

Astro を選択して React エコシステムの豊富なクライアント状態管理やダイナミックなルーティングを放棄しましたが、今ブログにはそれが必要ではありません。後で検索やコメントのようなダイナミックな機能が必要なら、Astro の island または別々のサービスに貼り付けられます。

## 検証

| 領域 | 執行命令 | 結果 |
| --- | --- | --- |
| オリジナル全体検証 | `npm run validate:posts -- --source` | トップページ \> (Validated 11 source posts) |
| 発行検証 | `npm run validate:posts` | トップページ (Validated 9 posts) |
| アストロビルド | `npm run build` | 通行(18ページ) |

この検証は、ブログの3つのプロジェクトとSigakのオリジナル記事の候補者の8つをフロントマッター検証対象にアップした後に実行されました。

## 次のステップ

- `new:post` スクリプトがハンガータイトルでslugを空白する問題を補完するかどうかを検討します。
- Vercel preview では、実際のレンダーリングとモバイル本文幅を確認します。
