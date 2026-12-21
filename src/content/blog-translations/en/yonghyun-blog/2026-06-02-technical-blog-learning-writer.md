---
title: A routine for learning from technical posts written with AI
date: 2026-06-02
type: deep-dive
project: yonghyun-blog
tags:
  - AI
  - Documentation
  - Architecture
summary: It does not publish the results created by AI as it is, but changes
  blogging routines and operating standards to re-explainable knowledge with
  questions and personal answers notes.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-06-02-technical-blog-learning-writer.md
relatedPosts:
  - yonghyun-blog/2026-05-31-ci-cd-github-actions-vercel
  - yonghyun-blog/2026-05-31-frontmatter-validation
translationLocale: en
translationSource: e291bf95b7d639f2b0be34099c44fa10c2abfc39a82932ce990323566c0f3e3e
translationAnchors:
  - 문제
  - 제약
  - 선택지
  - 결정
  - 구현-구조
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
  - 면접-답변으로-가져갈-핵심
  - 다음에-적용할-것
---

> A line summary: I created a writing routine that translates the implementation and writing that AI helped without publishing the same way, through questions and personal answers notes to the knowledge that I can explain.

## Problems

Creating this blog, Codex helped many work. Astro project structure, created frontmatter validation, attached CI/CD, and fixed the page and design together. thanks to it, the results improved quickly.

But the faster the speed is, there are other problems.When Codex is implemented and Codex is fixed up to the text, the text appears to be true and I can’t explain with my words “why you made this decision” when I read it again later.

This risk does not end to the extent that there can be errors or contradictions in writing. Tech blog is a document showing the basis for the judgment of the project. If the author publishes without understanding the content, the trust of the text and the project itself falls. If I do not explain what criteria I have reviewed and what I have accepted, the responsibility for the design decisions also weaken.

Specifically, there were many strange concepts in the beginning, such as CI/CD, frontmatter, branch protection, source mode. If you simply publish these concepts, they will remain in the portfolio, but in interviews or coding situations they may not be my knowledge.

The goal was not to make AI’s writing more beautiful, but to transform the results helped by AI into a routine that I can understand and explain again.

## Medicines

First, public and personal learning notes have different roles. public notes must resolve problems, options, decisions, verification, trade-offs. while personal notes are learning materials for preparing interviews and portfolios when I look again alone. here "I don't know well", "This concept is still anxious" should also remain the same content. mixing these two into one file, public notes become strange, personal learning becomes not honest.

And this routine. `yonghyun-blog` It should not be linked. In other projects, like Sigak, you should have been able to write development logs and technical texts in the same way. The faster you develop with AI, the faster the speed, but the process that people think and search directly can be reduced. In the end, to be a person who judges and designs themselves, even if the project is different, you need a device to resume learning and review. Therefore, the skill does not hardcod specific routes or project names, `project`, `sourcePost`, `mode`, `goal` I had to move in the same way.

Third, AI shouldn’t be allowed to think instead. If the user hides unknown concepts and makes an interview phrase right now it’s comfortable, but the learning effect is weak. So in learning or hybrid mode it was designed to ask questions before the final phrase.

## Choice

There were three ways I could think first.

| Method | Benefits | The limits |
| --- | --- | --- |
| Codex has completed the text. | Fast and good to see. | Things I don’t understand may be hidden. |
| I wrote all the articles myself from the beginning. | Learning is great. | Rate and speed is very slow. |
| After the AI design passes through a set of questions and personal answers notes. | You can bring speed and learning together. | It does not end at once and requires a recovery step. |

The decision was the third way. AI could create a draft, but that draft should not be just the final text. First I had to reveal the points I had to understand as a set of questions, and after leaving my first answer in the personal response notes, I needed a flow of public writing again.

## Decision

It divided the routine into three floors.

```txt
공개 블로그 글
  -> 문제, 선택지, 결정, 검증, 트레이드오프를 정리한다.

면접 질문 세트
  -> 이 글을 내 것으로 만들기 위해 답해야 할 질문을 남긴다.

개인 답변 노트
  -> 면접과 포트폴리오 준비를 위해 첫 답변, 부족한 개념, 코드 근거, 30-60초 답변을 분리한다.
```

That flow can be repeated. `technical-blog-learning-writer` This is the basis of this skill. `hybrid` The goal is to make writing for portfolio, and at the same time to make me able to learn and explain in an interview.

At first I could see the learning, the description, and portfolio forms separately. but the advantages of each mode were clear. the learning forms revealed the concepts I don't know, the description makes it easy to read public text, the portfolio forms showed the problem recognition and choice reasons. So I saw that it was better to combine these advantages into a common text form than to choose one.

The important rule of the skill is that "do not give a terminated phrase from the beginning"; especially in the learning text, you must first put the key questions at least once, for example, the following questions.

- Why did you choose this tool or rescue?
- What would be the problem if there were no changes?
- What is the verification actually proof of?
- What is the trade-off that made this decision?

The answer to this question will be my first.

If I get the finished phrase first, the expression may be better, but it may not reveal where I didn’t understand. On the contrary, if I get the question first, I have time to think and look for it first. This course must have written not a simple AI draft but leads to my learning records and interview answers.

## The rescue

This routine was more important than the text and skills boundaries.

| File or location. | Role |
| --- | --- |
| `docs/blog-learning-pattern.md` | The common structure of public text and the personal response notes principle. |
| `docs/writing-guide.md` | Connect the General Writing Rules with the Pre-Publishing Verification Procedure |
| `docs/next-actions.md` | Track what posts you have applied questions and personal answers notes. |
| `/Users/yonghyun/.codex/skills/technical-blog-learning-writer/SKILL.md` | Projects independent writing skills |
| `/Users/yonghyun/.codex/skills/technical-blog-learning-writer/references/blog-learning-pattern.md` | Models that can be used outside the repo. |
| `docs/interview-notes/private/` | Unpublished Personal Reply Note Storage Location |

What remains in the public storage in this structure is the writing patterns and operating principles. On the contrary, the personal response notes are placed in the ignored area so that they don’t go up to the public storage. This should be done with the portfolio text while ⁇ ining a fixed state, but personally can leave material that can be read again before the interview and practiced with words.

## The Trade.

The point of improvement is clear: even though I can’t hide the results that AI has helped, I can leave the criteria I reviewed and the concepts I understand. Also, every time I write, interview questions occur naturally, so portfolio and interview preparation are not separated.

Instead, it’s not the writing that ends at once. AI needs a step to create a design, I answer questions, and re-writing.

Another cost is personal notes management. if you separate public and personal answers, the file will increase. but this cost is intended cost. if you try to put all the issues in public notes, the text will be shy, and if you try to write as a public phrase, even personal notes, the learning records will not be honest.

## Verification

It is possible to verify the post as follows.

| Area | How to verify | The current meaning. |
| --- | --- | --- |
| Original Testing. | `npm run validate:posts -- --source --project yonghyun-blog` | 5 source post verification. |
| The motivation. | `npm run sync:posts` | `src/content/blog/yonghyun-blog/2026-06-02-technical-blog-learning-writer.md` Additional |
| Examination of | `npm run validate:posts` | 11 Posts Published in Testing |
| Automatic testing. | `npm test` | 9 Tests. |
| The Astro Building. | `npm run build` | Astro check 0 errors, 0 warnings, 0 hints / 20 page build |

This verification applies to the writing routine itself. It is first that it passes through the frontmatter and publication flow, rather than whether it looks good for writing.

## What I Understood

The question of using AI in development is closer to “how far and where I’m going to judge” than “will it be used”.

Codex can help implement and draft, but I have to understand how you defined the problem, which options you left, what the verification has proven. If this part is done by AI, the text may look good, but if you get a deep question in the interview, it will become weak.

So the blog should not be a simple outcome exhibition, but a learning loop. Public posts show clear results, personal responses notes reveal what I still don’t know, and questions sets connect between them.

There is also the reason why the question comes first: I have to think first, find and then answer, not accepting a good phrase, but the process of changing the concept into my language.

The reason why this routine can be applied to other projects is here. In an AI-developed environment, problems that people can easily overcome learning are repeated, even if the project differs. Therefore, a common structure requires issues, choice, decision-making, verification, and trade-offs. `yonghyun-blog` The issue system can also be applied in the same way as Sigak’s search/RAG design.

## What I have done to Codex and what I have reviewed.

The codex is the following.

- Blogging patterns.
- `technical-blog-learning-writer` Skills for rescue.
- Skills File Verification
- The text of this article.
- Source verification and build verification.

What I have to review is the following.

- There are no orders, file routes, errors in the text and document.
- Can I explain my problem, why I choose, verification, and trade-off?
- You did not accept the incomprehensible part and demand additional explanations.
- The set of questions is not too abstract and leads to real interview answers.
- The boundaries of public and personal response notes are ⁇ ined.
- This method can be applied to Sigak or future projects.

The important point is not to hide the fact that "AI has helped" instead I have to leave the results I have reviewed on what criteria and through what questions I have re-created into my language.

To be honest, there is also concern that if you were alone, you could not have progressed at this degree of speed and completion. But today it’s becoming everyday to develop with AI. So the important thing is not to hide whether AI uses it, but to accept the results created by AI, re-read, ask and verify while making it mine. Starting from the finished results and including this reversal learning that follows the design reasons and verification bases reversally can be explained positively in the portfolio.

## Viewing the code again.

When you see this routine again, check the order below.

| ordered | file | Questions to check. |
| --- | --- | --- |
| 1 | `docs/blog-learning-pattern.md` | What is the distinction between public and personal notes? |
| 2 | `docs/writing-guide.md` | How are the General Writing Rules and Preliminary Verification Connected? |
| 3 | `docs/next-actions.md` | Which text have you applied questions and answers notes? |
| 4 | `/Users/yonghyun/.codex/skills/technical-blog-learning-writer/SKILL.md` | When do you ask and when do you write? |
| 5 | `docs/interview-notes/private/` | Where do you leave the first non-published answer? |

The key is not to only see the skills files; the skills are the tools to run routine, and `docs/blog-learning-pattern.md` It’s the standard of that routine, and personal response notes are a place to check if I actually understood it.

## Questions to be explained in the interview.

To make this article my own, I must be able to answer the questions below in my language.

- What are the risks of publishing a technical text by AI?
- Why do I separate public blog posts and personal response notes?
- `technical-blog-learning-writer` Basic skills. `hybrid` What is the reason for it?
- Why should the question be answered first than the final phrase?
- This routine. `yonghyun-blog` Why can it be applied to other projects like Sigak?
- How can AI explain the part of helping in its portfolio honestly and positively?

## Reply to the interview.

One of the most important questions before publishing this article.

> To say that I have reviewed the implementation and writing created by Codex, should I be able to explain exactly what I checked and what criteria I accepted?

My answer was "read the text and make sure there are no errors, check if I am in a clear line, and ask for an explanation if I don't understand and go ahead after understanding."Based on this answer, the review is three stages. First, the command and file path, verify the errors of the facts relationship. Second, the problem and the reason of choice, verify that the trade-off can be explained by my word. Third, the incomprehensible part returns to the question without approval as well.

The greatest risk of publishing the technical text written by AI is here.The risk is not a simple mistake, but a weakening of the project trust and the author’s responsibility.If the technical text is the basis of the design judgment, the text that does not explain the judgment can rather cut the trust than help the portfolio.

The fact that I have developed with AI is not a thing to hide, but the concern remains that I could not have done if I were alone. So this routine is not a way to pack the results of AI as well, but a way to start from the results to learn the reason for design and verification and make it my judgment. If I have passed this process, the results helped by AI will eventually be the result I can explain and be responsible for.

## Apply the next.

- Apply the same routine to Sigak’s SchemaSpy.
- Apply this pattern from the first dev-log when creating a new project.
- Read the personal response note before interview.
