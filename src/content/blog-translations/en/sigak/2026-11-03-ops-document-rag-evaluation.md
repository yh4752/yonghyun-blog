---
title: Defining the evidence before choosing chunks in a RAG evaluation
date: 2026-11-03
type: research
project: sigak
tags:
  - RAG
  - Evaluation
  - Search
  - Testing
  - Architecture
summary: Instead of short news, select the public operating document as a
  evaluation corpus, and determine why you created a chunk and independent base,
  question pair, person review gate. It also distinguishes the range that is
  guaranteed by 70 fixture and 3-query smoke.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-ops-document-rag-evaluation.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: en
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

# Fixed basis before chunk in RAG assessment

> First fixed which part of the operating document supports the correct answer, and prepared to compare chunking and search methods on that basis.

## What to compare with short news?

Sigak is a service that collects technical texts and provides search and summary. There were already catalogues and evaluation tools for article search, but the RAG experiment that shared long documents search and answered needed different input.

The existing 41 article catalogs recorded in the June 2026 design were about 377 characters per article, combined with the title, summary and important reasons. Most of them entered one chunk and fixed-size and heading-aware chunking, but the effect of dividing the document boundaries is hardly revealed. This figure is the observation of the design material at the time and not the value re-measured the current service article length. [Problems at that time.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-20-ops-rag-evaluation-harness-design.md)

I had a question to solve before comparing the search engine. **What is the difference between each other and what is the difference between each other?** When starting a small RAG assessment, it is an example of reviewing corpus, gold evidence, question design together.

## Corpus has chosen the difference to compare.

| Choice | Benefits | The problem with this experiment. |
| --- | --- | --- |
| Articles in catalogue | Recycling of search and data. | Difficulty to see the effect of short and chunk boundaries |
| External Public Robot Manual | A long warning card. | Licenses, PDF passing, the scope of correct response review increases |
| Sigak Public Operating Documents | heading·command·interrupt response with the original review | Markdown center and project terms. |

The third was chosen. how to run, API contracts, projection rebuild and fallback could make the information spread into several sections as a question. Instead of reducing the cost of adding external documents, I accepted the limitation not generalizing this result to other domains or PDF pre-processing performance. [Decision and decision.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/superpowers/specs/2026-06-20-ops-rag-evaluation-harness-design.md)

and the `experiments/rag-evaluation/` It is placed in the independent Python package. Read only seven public documents including README, demo flow, API specifications, etc., and reuse the existing FastAPI embedding boundaries. The product's article search API or Elasticsearch·Qdrant index does not change to chunk units. [Prepared code.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

## The correct answer is not chunk ID, but the original location.

Fixed-size cuts on the basis of the token number, heading-aware takes into account the scripts and text-code blocks. The two methods are different from the number and boundaries of the chunk. If the correct answer is direct to a specific chunk ID, the correct answer should be re-created when changing the chunking.

So we saved the original location and quotes in gold evidence.

```txt
documentPath + headingPath + quote + quoteSha256 + evidenceId
                 ↓
각 chunking 결과에 근거를 다시 매핑
```

The original verification checks whether there is a quote in the specified document·heading after verifying the regular empty and hash of the quote. the document changes and when the old quote disappears, the evaluation is stopped. but the automatic check that the string exists only does not determine that the quote supports the correct answer sufficiently. [Dataset Testing](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py)

Suppose that the same command is repeated in the “Normal Run” section and the “Disability Recovery” section. If one fixed window takes two heading, there’s a problem. There’s a command in the chunk and there’s a disability recovery in the heading list, you can only recognize the wrong section phrase as the correct answer.

Chunk now heading-only real text piece `sourceSections` to keep the same document. **There is an accurate quote within the same heading piece.** The heading list and the whole text are not examined separately. This case was the implementation needed to match the points of different dividing methods. [Chunk creation and maping](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/chunking.py)

## 60 questions are not assigned to 60 independent information requests

The operating document contains many API names and settings. Question can also be a favourable configuration for BM25 if you write the word as well. The prepared dataset puts a lexical question and a semantic paraphrase each of 24 answerable intents. The two questions share the correct answer and the basis. Here we have a total of 60 unanswerable plus 12 and 16 cross-lingual items among the semantic questions. [Dataset and Writing](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/README.md)

The expression two other questions also share the same information requirement. The two independent samples can boost the certainty of the trial comparison. Implementation bootstrap 10,000 times to the intent unit after the intent average linking the difference in question-specific points. Total average, as well as lexical·semantic·cross-lingual·question type slice. The tool to look at predispositions has been prepared, but the nature and balance of the design has not yet been verified. [Indications are](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py), [The Runner’s Slice](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

The name of the indicator must also be read with justice. this experiment `Recall@5` This is the any-hit ratio of any-chunk that has been searched for. how many of all gold evidence have been found `evidenceCoverageAt5` If only one is searched when the necessary basis is two, the electron can be 1, and the latter can be 0.5 Chunk is a contract that distinguishes the fragmentation of the original basis from the fragmentation variing depending on the number of repeats. [Recall·evidence coverage](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py)

## Failure and people review not hide out of points.

Currently implemented combinations are six of fixed/heading × BM25/dense/hybrid. If the Embedding call fails and dense and hybrid do not run, it will run `FAILED` The score of the Answerable Question is included in the average as 0. Except the failure line, it only calculates the successful questions and prevents the result from looking good. Unanswerable is left in the performance results but is excluded in the ranking average. The generating ratio that reverses the accuracy of refusal is still a separate follow-up. [Execution code.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py)

If the person review is not completed, the full retrieval will be stopped. `REVIEWED` and `naturalnessReview=NATURAL` must be executed. `--allow-draft` It is the option of the command to verify the dataset structure, and it is not the reversal option of the entire retrieval. **All 60 DRAFT, 0 people reviewed** The . `NATURAL` You should not see the field and read that the examination is over. [Conditions of verification](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py), [CLI border](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/cli.py)

This evaluation package’s reranker·generator·LLM judge·respons calibration is untouched. `run` The command also informs Checkpoint B of the failure and fails. the fact that the model settings values or a function to verify eight combinations exist and the fact that the combination can actually run. [Current scope and plan.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/README.md)

## Verification

In the 2026-11-03 placement, 70 existing fixture of the assessment package have passed, which is a review of the basic maping, execution, collection contracts and not a new conduct of a full multilingual, productive and judge experiment.

Results below. **2026-10-10 The remaining past execution record in the development logs** It is. code·dataset·register read and contrasted. the table below is running and observing at the time. [At the time of verification.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-10-dev-log.md)

| Execution of the past | recorded results. | The guarantee. |
| --- | --- | --- |
| The Assessment Package `.venv/bin/python -m pytest` | 70 passed | Fixture Based Mapping·Execution·Configuration Rules |
| `validate-dataset --allow-draft` | 24 intent, 48 answerable, 12 unanswerable, reviewed 0 | Automatic inspection of rescue. |
| `prepare-review` | 60 review documents. | People are ready to check. |
| Deterministic `evaluate-retrieval --smoke` | 3-Query, 18-run, running failure 0 | HTTP connection and artifact creation |
| `build-report` | Report Create, Controlled | Read the same run results and convert to report |

At the time, smoke used dirty snapshot and hash-based deterministic embedding. meaning is not proof of quality search, chunking, latency improvement. Current runner also refuses deterministic embedding in full assessment, and the report indicates six baseline and the incomplete range of production assessment. [Runner](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py), [Report on the limits.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/report.py)

Non-verification is a total 60-query multilingual retrieval, eight combinations including reranking, the accuracy of generating answers, faithfulness, rejection accuracy, judge and person judgment consistency.

## Viewing the code again.

| file | to check again. |
| --- | --- |
| [dataset.py](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/dataset.py) | Question pair's correct answer·successful match, person review, original quote check |
| [chunking.py](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/chunking.py) | Fixed window does not confess the basis wrong when heading is over. |
| [metrics.py](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/metrics.py) | Any-hit Recall and evidence coverage, intent bootstrap |
| [runner.py](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/experiments/rag-evaluation/rag_evaluation/runner.py) | 0 points of failure question processing and corpus·dataset·settings snapshot |

## Question to explain again.

1. What is the difference in chunking comparison when using the news catalog?
2. How do you save the Chunk ID as a correct answer and how do you save the evidence span differ from maintenance costs?
3. When the same quote is repeated in neighbor heading `sourceSections` What is the reason you need?
4. What judgment can be exaggerated if Lexical·semantic pair is treated as an independent sample?
5. Why is it necessary for a person to see the correct answer and responsibility?
6. What are the quality claims that cannot be stated on the basis of 70 fixture and 18-run smoke?

This article compiled the design, implementation and past execution records in contrast with Codex. The user’s personal understanding or review was not described instead. The answer to the above question is left as an item to verify in the process of reading and explaining the actual basis.
