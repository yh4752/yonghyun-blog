---
title: "From TabM at 872 to Tree Expert E2 at 977: why residual correction beat
  a larger model"
date: 2026-09-02
type: deep-dive
project: lg-aimers-9th-competition
tags:
  - AI
  - Evaluation
  - Performance
  - Architecture
summary: After confirmation pre-processing and TabM submission, we combine the
  standard probability created by the previous player record with CatBoost
  residual correction to fix the process created by Public 977.3809532715.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-09-02-tabm-to-tree-expert-e2.md
sourceRepository: https://github.com/yh4752/lg-aimers-9th-competition
translationLocale: en
translationSource: 806869d4011f5c8da245e2156f645c52169e7580c94f38cce0631f19e0a03827
translationAnchors:
  - 문제
  - 전처리-stage-15
  - tabm-첫-제출
  - 선택지
  - 왜-e2로-바꿨나
  - 검증
  - 기각한-후속-후보
  - 트레이드오프
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
---

> One line summary: Instead of raising the TabM randomly, the past player record is based on probability, and only repeated errors are fixed with CatBoost.

## Problems

The first TabM is Public. `872.3920184667` The score was higher than the first CatBoost submission, but the difference with the top was big. The first thought of the solution was to increase the learning epoch or to learn the same model in multiple seeds and average.

The log was difficult to explain as a simple lack of learning. even in experiments confirmed up to 43 epoch, the best checkpoint was formed in 2-3 epoch. it was better to find what fault you missed than turning the same TabM for a long time.

## Pre-treatment stage 1 to 5

Pre-treatment cut the range into five stages without putting regularization and derivative variables in one time.

1. I compared TabM, FT-Transformer, TabNet and CatBoost.
2. We changed the shift and calibration one by one.
3. We have verified line interactions such as previous aggregations, defective indications, ID frequency.
4. The best candidates have been reviewed in other hours before and also in CatBoost.
5. In the full learning data, the basic pre-treatment and final candidates were compared again.

TabM was the best of the compared deep learning models. Yeo-Johnson conversion and single player calming did not overcome the basic configuration, while combining the current line's shooting handheld and taza handheld `hand_matchup` The silver showed the same improvement direction two hours ago and in CatBoost.

Basic TabM Brier in the overall learning comparison `0.2483070113`, `hand_matchup` More than a price. `0.2480974092` The final treatment. `dl_standard + hand_matchup` fixed to. `hand_matchup` It is not the statistics created in the entire assessment data, but the combination of only two values in the current line, so it also complies with the line independence rule.

## TabM first submission

Confirmation Pre-processing and TabM P2 were taught 3 epoch with full data. 3 epoch was a short time, not a randomly cut number. The previous hour had the basis that the optimal checkpoint in this verification was gathered in this range.

We also confirmed the hypothesis that increasing seed would be stable, but the TabM seed average is Brier than a single seed 3407. `0.000318` It was worse. here the experiment to turn “the same model longer, more” stopped. not giving up the entire TabM series but just stopped repeating this composition.

## Choice

| Choice | The Expected Point | Confirmed limit. |
| --- | --- | --- |
| The TabM Epoch | You can continue learning without the stars. | The best checkpoint has already been formed in the beginning. |
| TabM multi-seed average | It can reduce the trembling. | It was worse than a single seed in fixed testing. |
| Mix TabM and CatBoost Probability | They can reduce each other's failure to an average. | If you do not match the number of trees in the verification model and the distribution model, the same result cannot be reproduced. |
| The Anchor. | Repeat the previous success rate of the player as a starting point and focus on the failure. | Anchor is correcting the wrong direction and the model can follow the same way, so this time requires a check-up. |

## Why changed to E2?

Here there were two criteria that were similar to the names and easy to confuse.TabM was to judge whether E2 was actually improved **comparative model.** In the interior of E2. **anchor** It was not TabM forecast. in the previous learning data than the forecast point, it was the calculated success rate of the draw, the success rate of the season and the recent record calculated, and the output probability that was made completely reduced to the overall average when the sample was less.

Tree Expert E2's CatBoost does not predict the whole correct answer from the beginning `실제 정답 - anchor` When argumenting, CatBoost added the expected remains to anchor. it is a way to correct only the repeated errors in the first answer made with previous records rather than re-writing the test answer.

The reason I chose CatBoost is because it was good to deal with classical interactions like the player ID and the game situation. Seed 42, 2026, 3407 studied three models by average. In TabM previously, the seed average was bad, but in E2 the three seed average showed benefits from this verification before the same hour. not the model type, but the actual verification results were left on the basis.

## Verification

E2 was compared to the same TabM standard forecast in 2021→2022, 2022→2023, 2023→2024 three hours before. `0.0008375137` The weakest fold. `0.0003439904` The Bootstrap. `0.0006692336` It was just a better average and not a bad season.

Before submission, we compared order reversal, random mixing, re-placement and one line argument with 245,789 rows. `0` It was. not seeing the other rows of the evaluation file, even performance verification and separately checked.

Approved Public Submission `977.3809532715` TabM was about 104.99 points higher than the submission but not only the Public score difference claimed the general superiority of the remaining correction. in local, the same time before E2 this comparison was based on judgment and Public is the result once verified after that judgment.

## The rejected submission.

I tested several directions after E2.

- The previously confirmed TabM seed average was worse than a single seed 3407.
- The last season and the last season, T3 has been improved. `-0.0000505772` And the two rescue options were all worse.
- The layer remaining candidates had some average improvements but did not pass the worst fold and seed consistency standards.
- The XGBoost and LightGBM rest fixed S3 improved a little bit on average, but not at the minimum level of improvement, as well as the predictions with E2. `0.998` over it.

What is closed here is the fixed configuration written in the experiment. The T3 has been rejected is not useless for the entire time fitch. The S3 result was not interpreted by the failure of XGBoost and LightGBM series as a whole.

## The Trade.

Anchor remaining correction keeps the standard probability described in previous records as a starting point; small data changes also reduce the risk of total predictions to be reversed; while anchor is difficult to significantly change new patterns that has not been seen, and it is necessary to manage the statistical output and adjustment patterns together.

Three seed average increases the file size and reasoning time. The reason that allowed this cost is because the benefits were confirmed in three hours before and independence testing. During distribution, the model, fitch order, pre-processing and anchor hash should be the same as when verified.

## What I Understood

If the score is low, it’s easy to think that we should first make the model bigger. This time the biggest improvement came when we shared the problem. The part that the existing probability fits well was left the same and the errors repeated in a classical situation were taken by another model.

I also learned that the role division is more important than the number of anambles. if you increase a similar model, you repeat the same errors. the new model has to check directly in the same OOF line whether the existing model and other errors are corrected.

## What I have done to Codex and what I have reviewed.

Codex supported pre-processing campaigns and E2 learning, recovery codes, verification gate, submission pre-line independence inspection creation. I conducted the entire experiment in Kaggle and Colab and recovered logs and output.

I decided in the conversation which candidates would continue to run, where to spend the GPU time, and what the file would actually be submitted. But it was not a level that thanked myself for the technical validity of OOF calculations and line-independence checks and it was a large part that relied on Codex's description and checks results. The final result I checked directly from the outside was DACON Public `977.3809532715` The executive responsibility and the level of technical verification are not exaggerated as the same is the prejudice of this record.

## Viewing the code again.

| Data | See it again. |
| --- | --- |
| [Preliminary research records.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/docs/rounds/06-budgeted-preprocessing-campaign.md) | Stage 1 to 5 advances and reverse flows. |
| [TabM first submission record](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/docs/rounds/07-tabm-first-submission.md) | 3 Epoch Selection and Submission Integrity |
| [The E2 Agreement](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/experiments/tree_expert/e2_contract.json) | Fold, seed and acceptance standards |
| [E2 Teaching Code](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/experiments/tree_expert/e2_training.py) | How CatBoost Learn Anchor Rings |
| [E2 Explanation Code](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/experiments/tree_expert/e2_inference.py) | How to Combine Storage Models and Anchors |
| [Experimental officer.](https://github.com/yh4752/lg-aimers-9th-competition/blob/main/reports/EXPERIMENT_LEDGER.md) | Closed on the following criteria. |

## Questions to be explained in the interview.

1. What is the reason not to increase the epoch of TabM?
2. `hand_matchup` Why do we keep the rules of independence on this competition?
3. What is the difference between TabM comparison criteria and E2 internal anchor?
4. What is the reason TabM seed average declined and E2 seed average adopted?
5. Why have you seen the average improvement and worst fold improvement together?
6. Why is it not possible to say that only the public rise in E2 is always better?
