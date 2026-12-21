---
title: Organizing documentation for AI coding agents
date: 2026-05-31
type: deep-dive
project: sigak
tags:
  - Documentation
  - Architecture
  - Testing
summary: Setting AGENTS.md as a single source of rules and fixing the process
  that is aimed at improving the quality of AI agent cooperation in order to
  read, develop life cycles, verification doors, and session end loop.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-agent-docs-consolidation.md
relatedPosts: []
translationLocale: en
translationSource: 10cc1bc288ac52d7ac2cf3ce3af4823a42d685b86ec462cd7bcb2d492a3be6df
translationAnchors:
  - ai-에이전트가-더-잘-개발하게-만드는-문서-구조-만들기
  - 이-글에서-다루는-것
  - 배경과-문제
  - 선택지와-결정
  - 구현
  - 트레이드오프
  - 검증
  - 다른-프로젝트에-가져갈-원칙
  - 다음-단계
---

# Create a document resource that makes AI agents better develop.

> A line summary: The project documents referred to when Codex was developed began to be duplicated and contradicted in two places: creating a single source of the rules (AGENTS.md), re-designed into a four-block structure called "read order → development life cycle → verification gate → session end", allowing the agent to work consistently every session and not finish without verification.

## To deal with this article.

- Problem: In a project that is the main developer of AI coding agent, when the document followed by the agent is duplicated and distributed, the development quality turns down.
- Key Decision: Defining the single source of the rules, separating the variable information and stability rules, and forcing "complete" as a command word.
- Disclosing Capacities: Development Workflow Design, Perspective of Handling Documents in System, Structualization of Cooperation with AI Agents.

## background and problem.

Sigak is developed in a way that I implement and review coding agents like Codex, rather than directly coding by hand. **Project documents are not reference materials for people, but the context of execution of the agent.** The agent begins in the white of each session, read the document and acts as it is.

After the documentation came up, there were three problems.

First, the same rule was duplicated into two files. `AGENTS.md` and the Codex. `CLAUDE.md`(Claude Code read) was separate, and both included the architecture·technical stack·principles·MVP range. together were close to 470 lines. **Both were already opposed.** It is point. `CLAUDE.md` There is a test command. `AGENTS.md` No, and the opposite. `AGENTS.md` I have a blog rule. `CLAUDE.md` If there are two sources of the same rule, it’s definitely a draft.

Second, a stable rule and a frequently changing state was mixed in one file. `AGENTS.md` The "MVP Scope: Current Included/Later" `STATUS.md`·`ROADMAP.md` If this is stuck in the rule file, you need to repair several places every time the state changes, and if not, the agent will work in the old range.

Third, there was no "where to read from."There were more than 2,000 lines of agency documents, there was no routing to tell you where the current state is, where the next thing to do, where the design of this task is.The agent scratched the context every time or didn't read and guessed the key document.

The main cause was one. **The document was administered only as "which people read", not designed as "the system run by the agent".**

## Choice and Decision

There were three options for repair methods.

| Choice | to be | Costs |
| --- | --- | --- |
| Keep two files + just add the synchronization rules | Maintain the existing structure, add the rule "If one repair the other side" | Minimum change but the root cause remains. |
| Routing/Test Additional, Integration Stay | Read the order and complete the gate. | It works, but the reversal. |
| **Integrate AGENTS.md into a single original** | The rule is one place, the other file indicates it. | Reproduction costs great but draft causes removed. |

I chose the third. the reason was clear. Drift is not blocked by the rule to "be careful". **The source is one, it cannot contradict.** `CLAUDE.md` Only the tools-only information (build command, file responsibility) is left, all the rules are `AGENTS.md` After the meeting, he stated that "Agents.md wins in the conflict."

## and the

`AGENTS.md` It is re-created in seven blocks, four of which are key.

**1. read order + state position table (§0).** The agent did not read in any order every session.

```txt
1. AGENTS.md         (규칙)
2. docs/STATUS.md    (현재 상태)
3. docs/ROADMAP.md   (다음 할 일)
4. 해당 spec/plan    (이 작업의 설계)
5. CODING_CONVENTIONS.md (코드 작성 전)
```

And made the "which information is where it lives" as a table, allowing the same information not to be re-coped into the rule file. `STATUS.md`·`ROADMAP.md` I left and left only the pointer.

**The development cycle of life (§3).** I have been clearing the flow that existed only in silence, connecting a real directory to each stage.

```txt
결정    -> 구조적 결정이면 docs/decisions/ 에 ADR
스펙    -> docs/superpowers/specs/
계획    -> docs/superpowers/plans/ (체크박스 task)
구현    -> 가장 작은 유용한 변경
검증    -> Definition of Done 게이트 (아래)
기록    -> STATUS 갱신 + 세션 마무리
```

**Definition of Done Verification Gate (§4).** "What to return is finished" was forced in one place with the exact command by service. before this was spread into three files.

```bash
# backend
./gradlew test
./gradlew check
# frontend
npm test
npm run lint
npm run build
# ai
.venv/bin/python -m pytest
```

The core »**Do not write the unreversed command as a success; report what has not been verified as a non-test.** This is exactly the same roots as the dev-log writing rules prepared in the same session (writing only the facts verified in the session). AI agent is easy to build a promising success, and it ends without verification if it does not put the definition of completion into command.

**4th session completion rub (§6).** At the end of the session STATUS update → dev-log creation → topic-queue earning → verification/non-verification report closed in one procedure.

`CLAUDE.md` from the header.”`AGENTS.md` The rule is the original, agents in conflict first," and reduced the duplicated principle·git·test bloc to a pointing paragraph. Build command·file responsibility left only tools-only information.

## The Trade.

It is clear that the source of the rule has become one, and the draft has become structurally impossible, and the agent should read only "Basic 1 + Current Status 1 + Applied Plan 1" every session.

There is a delay. integrated re-creation has not had any editing costs, and in the future, when changing the rules, you must judge "Is this a stability rule (AGENTS) or a volatility state (STATUS/ROADMAP)" every time. This classification cost is considerable because it is cheaper to keep the boundaries consciously than the confusion that occurs when the classification is blurred.

`docs/superpowers/specs|plans` README, which describes the role and format, has not been created this time and has been postponed the next. There is no actual template to refer to §3 of life cycle yet.

## Verification

This task is not a code, but a document structure change, verification is "whether intentional changes are reflected in the actual file."

- `AGENTS.md` Re-create in 7 blocks (read order / project / architecture / life cycle / DoD gate / coding rules / finish loop / git·security). the variable information (MVP Scope) is removed and replaced with STATUS/ROADMAP pointers.
- `CLAUDE.md` In the header, the original assignment explanation, duplicate the principle block to a pointing paragraph.
- The command in the DoD Gate used the values verified in the actual project settings (`frontend/package.json` of `vitest run`/`eslint .`/`tsc -b && vite build`, `ai` of `.venv` and the pytest.

Not yet verified: this rescue **It actually improves the quality of the agent’s development.** In the next development session, Codex will be confirmed to work according to the new structure. Now it is a stage of preparation of the structure, and the effect measurement is untested.

## Principles to take into another project.

If an AI agent is the main developer project, it’s better to start this from the beginning.

1. **The rule is a single source.** Do not put the same rules on two files; the tool-specific files only refer to the original.
2. **Separate stability rules and variation status.** Frequently changing range and progress situations are not placed in the rules file.
3. **Order of reading.** Give the agent "What and where to read in any order" in the first line.
4. **Completed by order.** "done" should be a list of commands not an opinion, but a list of commands to pass. What is not verified is compelled to report as non-verification.
5. **Closing the session rope.** At the end of the report, the status renewal/register/report is made in one procedure.

Not writing documents. **Operating system of the agent.** Designed as, cooperation with AI will maintain consistency even when it starts back in each session.

## The next step

- `docs/superpowers/README.md` Create the spec/plan directory's role and writing format. (life cycle §3 refers to real templates)
- In the next development session, Codex will follow the new AGENTS.md structure to work and see if verification gates and completion loop are actually working.
