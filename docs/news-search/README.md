# 뉴스 검색과 RAG 연재 편집 기록

다섯 편과 Projects 소개의 원본을 이 폴더에서 관리한다. 기존 글 주소와 댓글을 보존하기 위해 permalinkProject를 유지한다. 수정 후 `npm run sync:posts -- --project news-search`를 실행한다.

## 당시 기능에 관한 근거

복원 자료의 CLAIMS 원장에서 CONFIRMED인 범위만 사용한다. 출처 유형은 원장 기준이며 제안 코드만으로 적용을 추정하지 않는다.

| 범위 | claim_id | 출처 유형 |
| --- | --- | --- |
| 원본 ES 이전과 이후의 역할 구분 | CLM-041 | USER |
| 하루 2회 | CLM-001 | USER, CODE, PROPOSAL |
| 10분마다 신규 처리 | CLM-003 | USER, CODE, RUNTIME, RETROSPECTIVE |
| 두 검색의 결합과 검색용 색인 | CLM-014, CLM-005 | USER, CODE, RUNTIME, RETROSPECTIVE |
| RRF | CLM-015 | USER, RETROSPECTIVE, CODE, PROPOSAL |
| LLM 상대 날짜 해석 | CLM-064 | USER, CODE, PROPOSAL, RETROSPECTIVE |
| 두 저장소에 날짜 적용 | CLM-065 | USER, CODE, RETROSPECTIVE |
| 공통 검색과 기사 목록 반환 | CLM-062, CLM-060 | USER |
| FastAPI 답변 생성 | CLM-021 | USER, RETROSPECTIVE |
| 자체 화면으로 전달 | CLM-022 | USER, CODE, RETROSPECTIVE |
| LangChain 요약과 스트리밍 | CLM-061 | USER, CODE, RUNTIME, PROPOSAL, RETROSPECTIVE |

## 이미지와 실행 기록

- architecture.png는 한국어 발표 PDF 1장의 기능도 영역을 내보낸 파일이다. 기술 아이콘도 같은 발표자료에서 가져왔다. 이 그림만으로 배포 환경, 세부 실행 순서, 동시성은 확정할 수 없다.
- RECONSTRUCTED · runs.png와 airflow, detail로 시작하는 PNG는 12월 17일 Airflow 화면 원본이다. 워커와 응답 JSON은 저장 기록의 발췌본이다. 세 저장소의 전체 ID를 대조한 뒤 CSV에는 서로 구별되는 8자리 접두어만 실었다. 49건 실행과 331건 제목 평가는 별개다.
- RECONSTRUCTED · 1편의 325건 비교는 가상 데이터다. 2·3·5편의 검색 비교는 같은 세션의 순위, 회차별 중앙값과 실행 로그에서 가져왔다. 4편의 B35와 B51은 별도 자동 분석 평가의 익명 기사 번호다.
- 3·5편에서 언급한 임베딩 후 병렬 실행은 CHAT-03의 CODE / PROPOSAL이다. CLM-014, CLM-062의 확인 범위는 검색 결합과 코어 공유까지다. 당시 실행 순서와 성능 원인은 미확정이며 CLM-044는 HOLD다.
