---
title: Why I chose temporal out-of-fold validation over random splits
date: 2026-09-02
type: deep-dive
project: lg-aimers-9th-competition
tags:
  - AI
  - Evaluation
  - Testing
  - Architecture
summary: This random division can create optimistic verification in baseball
  data with a time order and, three times before, arrange the judgment that this
  OOF is defined as a common test.
featured: true
draft: false
canonicalProjectPath: docs/blog/2026-09-02-temporal-oof-validation.md
sourceRepository: https://github.com/yh4752/lg-aimers-9th-competition
translationLocale: en
translationSource: 2c5d16fdb0b087b099424ed5a1a1b1b72bbf080f88855eb81f32fe35d622c85e
translationAnchors:
  - 문제
  - 제약
  - 선택지
  - 결정
  - 구현-구조
  - 검증
  - 트레이드오프
  - 결과
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
---

> A line summary: First fixed a test method similar to the actual forecast situation before selecting the model.

## Problems

The LG Aimers 9th challenge was the problem of predicting the chances of success by players and matches that can be known right before the match. It simply does not end in meeting success and failure. If you said the chances of success are 90%, there should be a reason to be so sure.

The Brier Score, the competition indicator, is the average value that multiplies the difference between the predictive probability and the actual correct answer. The lower it is the better. The models given 90% chance of success in a failed test receive a greater score than the models given 60%.

In the beginning I thought about how to randomly divide learning data, because it is easy to implement and it can be logged in the data of all seasons, but baseball data has a stream of players and seasons. If similar period records of the same players are mixed with learning and verification at the same time, the test could be easier than the real situation that first met the next season. Local score was good and there was a risk not to be connected with the submission score.

## Medicines

In addition to the performance, I saw four conditions together when determining the verification method.

- After the previous season, I had to predict the next season.
- One line of assessment data had to be independently predicted without seeing another assessment line.
- Kaggle's Tesla T4 GPU had to share limited running time with 2 copies.
- After checking the public score, I decided not to use the way to re-elect weight or correction strength.

The second condition is directly linked to the rules of the competition. If you re-calculate the player frequency or average in the entire evaluation file, you will refer to the information of the other evaluation lines. It is possible to view the statistics pre-created with learning data as the player ID of the current line, but it was prohibited to create the statistics of the evaluation line.

## Choice

| Method | Benefits | In this project. |
| --- | --- | --- |
| randomly divided. | Fast and high data use. | Similar times with the same player can be mixed on both sides, making it an easier test than future forecasts. |
| 2024 Single Holdout | It’s good to check out the most recent season changes. | In a season of coincidence, judgment can be trembling and missing the old form of change. |
| Three times before. | We repeat the forecast for the next season over several years. | You need to learn the model more than three times, making it more time and storage space. |

I didn't give up the verification to see only one last season. The recent distribution was written as an assistant signal seeking a candidate. But the common test choosing the final candidate was set three times before.

## Decision

The next three periods are fixed in time.

```text
2021년까지 학습 → 2022년 예측
2022년까지 학습 → 2023년 예측
2023년까지 학습 → 2024년 예측
```

Each verification line is predicted by a model that has not learned the correct answer of that line. This prediction is called OOF (out-of-fold) prediction. In this project, the fold is divided on the basis of time, so OOF is close to “the possibility of submission of moulds given by the previously learned model in the next season.”

The first common standard was the R9 CatBoost anchor. Anchor means the standard chance that the subsequent model must overcome. R9 made 746,504 OOF forecasts three hours ago and Brier `0.24825099524638927` After that, the candidate compared directly with R9 only when the results were made in the same verification method as the same line.

## The rescue.

It was not enough to collect the results of the experiment in one table. if the verification method is mixed with different numbers, it is easy to misinterpret the small Brier difference. `experiment_registry.json` in `comparison_group` The same comparison group means that the same data division and the same comparison procedure are used. if the group is different, the numbers are similar, but they do not set the same number directly.

Conditions of submission were also managed by the Star Contract. `accepted` Know, the competition rules have passed the examination, verified whether the model written in the verification and the hash of the submission model are the same. The candidate appears good, but if one of these conditions is empty, he did not pass to the submission packaging.

The line independence was tested by changing the order of reasoning: the original order, reversal, random order, different placement sizes and one line reasoning should not change the probability of the same line. This test was a device to leave the fact that “the code does not refer to the whole line of evaluation” as a result.

## Verification

This is the rest of the experimentation.

- The R9 standard line created 746,504 OOF lines three hours ago.
- The R9 Brier `0.24825099524638927` It was.
- Next Tree Expert E2 is separate `e2_temporal_3fold` In the comparative group, all three folds were better than standard chances.
- Average weight improvement of E2 `0.0008375137` The weakest fold. `0.0003439904` was .
- E2 submission candidate's line independence audit objects were 245,789 and the maximum predictive difference was 245,789. `0` It was.

R9's 746,504 lines and E2 audit's 245,789 lines are different output purposes. the electron is the OOF scale of the common standard line and the latter is the independent audit scale performed on the E2 submission candidate. the two numbers were not matched as the same verification sample.

## The Trade.

Time ago this OOF was a big calculation cost. If you changed one fitch, you had to re-learn the models of several seasons. Instead, only in one season I was able to draw randomly improved candidates. In fact, the average Brier improved but there were a lot of experiments that were dismissed by a particular season.

Three hours ago does not completely replace all the future. If the distribution after 2024 is completely different from the past, this verification can also be missed. So I have seen the latest fold, the worst fold and the interdimensional return separately. It was a supplement to not make conclusions with one number.

Instead, the speed of comparing experiments was slowed. verification protocols were different and they could not be directed. yet it was safer than treating the scores of different tests to the same scale.

## Results

The highest confirmation score of submissions passed through this verification system is Public by Tree Expert E2. `977.3809532715` This number is not the score of this verification method itself before a time; it is the result of the model that has actually been submitted through a predefined comparison and regulation check.

On the contrary, even if it seemed good at the local, the conditions of the distribution model and verification model were different or the candidate with one fold was not submitted. I preferred the state that could explain “why you should submit this file” rather than getting one more score.

## What I Understood

At first I thought that the type of model and learning time depend on the score. Through the experiment, the order changed. First it was necessary to create a test similar to the operating situation and leave only the improvements repeated in that test and the choice of the model was also meaningful.

OOF was not a simple cross-verification file; it became the anchor of the next model and the material to analyze the remains, and it became a common coordinate to choose anamble weight.

## What I have done to Codex and what I have reviewed.

Codex has helped me to create experimental codes and verification tools, output hash inspections, line-independence tests and document designs. Full data learning and Kaggle·Colab run I did directly and returned logs and ZIPs.

I decided whether I would actually turn the candidate, whether to stop on which criterion, whether to choose the submission file. especially after verifying the competition announcement, I put the independence conditions in the experimental contract and saw the public score and also directly reviewed the principle of not re-adjusting the post-processing. Even if AI wrote the code, I think that the meaning and submission responsibility of the results remain to the user.

## Viewing the code again.

| Data | See it again. |
| --- | --- |
| [The whole project.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/docs/PROJECT_RETROSPECTIVE.md) | Verification, Pre-Processing, Submission and Failure Connected Full Flow |
| [The experimental journey.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/docs/EXPERIMENT_JOURNEY.md) | How each result changed the next hypothesis |
| [Experimental officer.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/EXPERIMENT_LEDGER.md) | Verification and acceptance. |
| [The Experimental Registry](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/experiment_registry.json) | `comparison_group` Public scores and evidence routes. |
| [Experimental Execution Agreement](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/docs/EXPERIMENT_CONTRACT.md) | Conditions to pass from training to submission. |
| [Registration Testing](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/tests/test_experiment_registry.py) | Tests that prevent the status and numbers from being wrong recorded |

## Questions to be explained in the interview.

1. Why is the random division able to create optimistic scores in this baseball data?
2. What is the difference between this OOF and the common OOF?
3. `comparison_group` Why did you not compare these two other Brier directly?
4. Why did you see the worst fold apart in addition to average improvement?
5. How does the test, which has changed line order and placement size, verify the line independence?
6. What did I verify directly to accept the result of the code created by Codex as my judgment?
