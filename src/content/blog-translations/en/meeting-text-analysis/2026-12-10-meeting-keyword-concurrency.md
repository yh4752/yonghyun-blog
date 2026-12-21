---
title: All 32 messages were saved. Why did the keyword count stop at five?
date: 2026-12-10
type: deep-dive
project: meeting-text-analysis
tags:
  - Backend
  - Database
  - Testing
summary: All 32 meeting messages were saved, but the test counter stopped at 5.
  I compare it with the rebuilt system, which returned 67 for the same input,
  and examine aggregation at read time and SQLite write locks.
draft: false
canonicalProjectPath: docs/blog/2026-12-10-meeting-keyword-concurrency.md
translationLocale: en
translationSource: 072d48336a588cd02f1feabcceefb4d860a78052add0422f573c787880bd0bb4
translationAnchors:
  - 1-예약-3회는-어떻게-만들어질까
  - 2-한-사람씩-저장해도-숫자는-틀릴-수-있다
  - 3-복원본은-메시지별-기록을-남긴-뒤-조회할-때-더한다
  - 검증-결과
  - 5-sqlite-잠금과-낙관적-락은-어떻게-다를까
  - 6-실험에서-확인한-범위
---

Recovered the system that receives the meeting message and shows the main word in the wordcloud. `예약 3회` The server is in this meeting room. `예약` Even if different people send messages with the same word at the same time, the server must add the number of times each message.

to check this. `예약` I sent 32 messages in the same room at the same time, the initial number was 3 and the answer was correct. **3 + 32 × 2 = 67** Yes, the actual recovery copy returned 67 but read the total and calculated after covering the method as a test to make the same condition, 32 messages were all saved, but the total **5** stopped in.

![Two meetings messages and three reservations.](../../../blog/meeting-text-analysis/assets/2026-12-10-meeting-keyword-concurrency/01-room.png)

*Figure 1. the recovery example screen. 2 messages on the left, down to the right `예약 3회` I see it.*

## How to make the “Third Order”?

in Message `예약` Once you enter one, once you enter two, the same word contains two. **The Message.** Come to **The number of words.** They are different values. for example, in two messages `예약` Each one, two times, has a number of messages, and the number of appearances is three.

![FastAPI extract, SQLite storage transactions, screen viewing order](../../../blog/meeting-text-analysis/assets/2026-12-10-meeting-keyword-concurrency/02-message-flow.png)

*Figure 2. one message processing flow. the keyword is extracted and then saved, and when searching it is combined separately.*

| Stage | Really doing. |
| --- | --- |
| Keyword extraction. | Spring server sends a message to FastAPI and receives words and times. `예약 예약` In the example. `예약 2회` Go back. |
| The Message. | Room in SQLite. `revision` Up to 1, save the number of messages and keywords per message in the same transaction. |
| and renew. | The browser periodically checks the room status. `revision` If this changes, you will receive a snapshot containing messages and collections to update the screen. |

from here **transactions** It is a unit that connects several storage tasks to one. if a keyword storage error occurs, the message will be stored and `revision` The gathering goes back together. `revision` The number that the browser recognizes the changes in the room state. In the ordinary meeting rooms used in the experiment, 1 increases whenever one message is stored. If no key word is extracted, a new message must be displayed on the screen, so the number is uploaded.

## Save one per person, the numbers may be wrong.

Keep the whole room in one box and every request. **Read → +2 Calculate → Cover** It is a problem when both requests A and B read the same value 3 and then start writing.

![Two requests each read the initial value 3 and covered by 5 timeline.](../../../blog/meeting-text-analysis/assets/2026-12-10-meeting-keyword-concurrency/03-lost-update.png)

*Figure 3. both A and B succeeded in writing.B saved the value calculated as 3 first read, so A added 2 disappeared.*

A first saved 5 and then when B's writing is executed, the command received by DB is already finished calculation \*\*‘Save 5’\*\*. The value delivered by B has no increase of A so the total remaining in DB is just 5 and thus the first reflected change covers the phenomenon after writing \*\*lost update\*\*.

When reproducing, you create a test total table, and the task unit that executes each request is the thread right after reading the total. `CyclicBarrier` Barrier will wait until all the fixed numbers of thread arrive at the point. **After reading all three, the first writing begins.** In the storage phase, we used the real message storage method, and also covered the test total within the same transaction. The original storage path of the recovery does not have this test table.

## 3. the recovery copy will be added when you leave a message record after searching

The recovery copy gives each message a separate ID and records the number of times when the same word enters. For example, if two new messages enters room A, the storage form is as follows. Room B also has the same word but does not include it in the total of room A.

| Room | Message ID for example | Keyword | The number of times. |
| --- | ---: | --- | ---: |
| A | 101 | reservation | 1 |
| A | 102 | reservation | 2 |
| A | 103 | reservation | 2 |
| A | 104 | reservation | 2 |
| B | 201 | reservation | 4 |

When searching, link the message and keyword lines to ID. `WHERE` Choose the current room, `GROUP BY` With the same word, `SUM` Add the number of appearances of each message to. in the above example of room A `예약` and `1 + 2 + 2 + 2 = 7` is .

```sql
SELECT mt.term, SUM(mt.count) AS total_count
FROM messages AS m
JOIN message_terms AS mt ON mt.message_id = m.id
WHERE m.room_id = ?
GROUP BY mt.term
```

`revision` If you need to save one value separately, then you ask the DB to say \*\*‘Add 1 to the current value’\*\*. When A changes 2 to 3, and B runs afterwards, the SQL of B adds 3 to 1 stored in the DB. The first reading is when the number covered in the application and the result changes.

```sql
UPDATE rooms
SET revision = revision + 1
WHERE id = ?
```

## Verification Results

Message to the room 2. `예약` The 3rd, `revision` I put one message with the same keyword four times in another room, and verified that the collection of the tested room was mixed in another room.

| The item. | The experimental conditions. |
| --- | --- |
| Request at the same time. | 2 or 6 or 32. |
| Common entry. | every request. `예약 예약` One thing. |
| Message and Revision. | Each of them `초기 2 + 성공한 요청 수` |
| Expecting Keywords. | `초기 3 + 성공한 요청 수 × 2` |
| Environment of operation. | Spring MockMvc, real SQLite 3.50.3, DB Connect Pool up to 4 |

The backup called the MockMvc stored API. FastAPI replies `예약 2회` In comparative experiments, the same input and simultaneous number of tasks called the storage method directly, and read the sum and then passed the barrier. On both routes, each HTTP 201 response and DB commitment were made a success criterion.

![In simultaneous requests 2 , 6 , 32 cases, a bar graph compared with a recovery set of 7, 15, 67 and a test total of 5, 5, 5](../../../blog/meeting-text-analysis/assets/2026-12-10-meeting-keyword-concurrency/04-keyword-results.png)

*Figure 4. the recovery is added twice every time requests are multiplied. The total test for all tasks that read the same value 3 was 5 regardless of the number of requests.*

| Request at the same time. | Success / Failure | Comparison Experiment Success / Failure | The Message · Revision | Expectations | Recovered group | Tested gun. |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2 is | 2 / 0 | 2 / 0 | 4 · 4 | 7 | 7 | 5 |
| 6 is | 6 / 0 | 6 / 0 | 8 · 8 | 15 | 15 | 5 |
| 32 is | 32 / 0 | 32 / 0 | 34 · 34 | 67 | 67 | 5 |

Save the message. `revision` Silver was the same on two routes. the star room is 1 message, `예약` The fourth, `revision` The message-specific data stored in the comparison experiment also came out 7·15·67 when summarized to SQL. **Successful answers, messages numbers, and change numbers can all be correct, but the assembly may be wrong.** This is revealed in this comparison.

## What is the difference between SQLite lock and optimistic rock?

One connection in the same SQLite file keeps the transaction writing with another connection. **other room.** Updated. set the waiting time for the second connection to 0. `SQLITE_BUSY` The data is different in each room, but requests for the same DB file can be complied with permits for writing even if the room is different.

| The situation | What happens. | What results can you see. |
| --- | --- | --- |
| Lack of renewal. | The number calculated with the same previous value is covered by the following request. | The commitment is successful and the final sum is wrong. |
| SQLite Writing | Other links are not allowed to write new when they have authorization to write. | The time of the experiment. `SQLITE_BUSY` has occurred. |
| The Optimist Rock Conflict. | Previously read version. `WHERE` Placing in the condition, it detects the case other requests first uploaded the version. | There are no conditions, there is a renewed line. |

The key word of this recovery is stored in a line of message, `revision` Silver DB increases directly. therefore, in this verification there is no reason to add optimistic rock, so the existing implementation has been ⁇ ined. `SET count = count + ?` There is also a way to increase atoms. in the current structure, there is no need to match total and source data separately, and instead when renewing the screen, it costs reading and aggregating the keyword lines. In this experiment, we did not compare the search performance of the two designs.

## The scope of the experiment.

This record is a local experiment carried out in the backup. The number of requests was up to 32 but DB connections were up to four and SQLite's writing goes one by one. All tasks ended with the storage results countered. Real network and NLP including response time, long-time load, repeated re-transmission, operating system at the time of military service are outside this experimental range.

To re-confirm JDK 17 and Maven dependency, run the test below in the backup storage root prepared. `RoomStore.kt` Simultaneous request and lock. `MeetingConcurrencyExperimentTest.kt` At that time, the local running used the cache Kotlin compiler and JUnit Launcher.

```bash
./server/mvnw -B -f server/pom.xml -Dtest=MeetingConcurrencyExperimentTest test
```

Codex supported the creation and execution of the experimental code. The figure in this text was arranged based on three local execution logs.

- [SQLite isolation level and writing behavior](https://www.sqlite.org/isolation.html)
- [SQLite error code SQLITE\_BUSY](https://www.sqlite.org/rescode.html#busy)
