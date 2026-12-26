# Twilio · 통화 중 정정이 오래된 승인을 만났을 때

> 2026-12-26 · 자체 ML 분석 엔진과 IL LABS Quality Engine(QE)은 설계·구현·검수·발표 범위에서 제외한다. 일반 회귀 시험과 대회 필수 기술은 유지한다.

**확정 시연** · 발신자가 새 물량이라고 말한 뒤 같은 상자라고 정정한다. 이전 질문에 뒤늦게 도착한 동의가 새 버전을 확정하지 못하게 한다.

제품별 테스트에서 끼어들기, 지연 응답, 재연결 순서를 바꿔 시험한다. 음성 경로에 ORBIT을 추가하지 않는다.

**인수 조건** · 실통화에서 질문 버전과 최종 확인을 대조한다. 연결이 끊겨도 확인된 수정 요청은 한 번만 저장해야 한다. 텍스트 연습은 별도 기록한다.

**Design · v1.0 · 2026-12-25**

Interrupt a live call, correct a claim, and see exactly which version was saved.

설계 제안 · 구현 및 통합 검증 전 · 시연 구성 확정

## “24개 더요. 잠깐, 아까 말한 상자예요.”

현장 담당자가 통화 중 앞말을 정정한다. **AI가 말하던 내용을 멈추고, 사용자가 실제로 확정한 마지막 내용만 남길 수 있는가?** 목소리만으로 권한을 부여하거나 지급을 지시하지 않는다.

### 첫 통화와 독립 실행

심사자가 전화를 걸면 가상 사건 하나를 고른다. 전화만으로 정정이 끝나고 접수 번호와 남은 확인 사항을 들을 수 있어야 한다. 화면은 통화 중 질문과 버전이 바뀌는 이유를 보여준다. 다른 대회의 웹사이트나 블록체인이 꺼져 있어도 자체 모의 업무 저장소로 작동한다.

> **Caller** — We found another 24 units.
>
> **Agent** — Are these new boxes, or the ones already listed by B?
>
> **Caller** — New ones. Wait, they're the same boxes.
>
> **Agent** — I’ll keep the count at 76. Should I record that these were already counted?

```mermaid
sequenceDiagram
  participant C as Caller
  participant T as Twilio
  participant V as Voice agent
  participant S as Case store
  C->>T: Correct the report
  T->>V: Final utterance
  V->>S: Check scope and hold current revision
  S-->>V: Hold confirmed
  V-->>T: Read back proposed change
  C->>T: Interrupt and correct
  T->>V: Interrupt then final utterance
  V->>S: Read latest revision
  V-->>C: Ask a new question
  C->>V: Confirm new statement
  V->>S: Save conditional on unchanged revision
  S-->>V: Receipt or conflict
```

### 구현 순서

| 작업 | 입력과 책임 | 관찰할 결과 |
|---|---|---|
| VOI-01 · 통화 | Twilio 번호 → 서명 검증된 웹훅 → ConversationRelay → WSS 세션 | 실제 호출과 합성 재생을 구별하고 세션을 가상 사건에 연결 |
| VOI-02 · 대화 | 부분 발화는 임시 표시. 끼어들면 이전 출력·대기 중인 질문을 폐기하고 최종 발화만 해석 | 늦게 도착한 모델 응답과 지난 질문에 대한 “네”는 저장을 유발하지 않음 |
| VOI-03 · 정정 | 권한 있는 정정 요청은 보류 성공을 확인한 뒤 질문 ID·사건 버전·정정 내용을 연결 | 최신 버전이 달라지면 다시 질문. 저장 영수증을 받은 뒤에만 접수 안내 |
| VOI-04 · 복구 | 단절이나 응답 유실 시 미완료 상태를 보존하고 재인증 후 기존 요청을 조회 | 중복 접수 없이 이어가거나 확인할 내용과 함께 담당자에게 인계 |

### 반례와 합격 조건

- 같은 상자라고 정정 → 76개 유지. 새 물량이라는 진술만 받으면 24개 검증 대기. 음성만으로 100개 확정 금지.
- 재확인 직전 다른 담당자가 수정 → 오래된 답은 무효. 달라진 조건 한 가지만 읽고 다시 확인.
- 저장 직전 통화 종료 → 승인으로 해석하지 않는다. 저장 직후 단절 → 재접속 시 같은 접수 번호 한 개만 조회.
- 미인증 발신 → 실제 업무 잠금이나 쓰기 불가. 체험은 격리된 가상 사건으로 제한하고 앱에서 통화 녹음은 기본으로 끈다.

**전환 기준** · 끼어들기부터 출력 중지까지의 지연, 정정 후 잘못 저장한 건수, 재질문 횟수와 단절 복구율을 기록한다. 현장 식별자 낭독이 대화를 방해하면 기존 방문 일정 후보로 바꿔 2시→3시 정정과 동시 선점을 비교한다. 같은 버전 검사는 유지한다.

**제출 준비** · [Track 1 규정](https://twilio.devpost.com/rules)과 [ConversationRelay 메시지](https://www.twilio.com/docs/voice/conversationrelay/websocket-messages)를 대조한다. 심사자가 실제로 쓸 수 있는 전화번호 또는 발신 트리거와 사용 번호, 실행 가능한 전체 공개 소스·허용 라이선스·설정 예시·설치 안내를 준비한다. 실제 통화 영상을 공개 YouTube에 3분 미만으로 구성한다. 합성 시험만으로 통화 검증을 마치지 않는다.

## 공통 예제와 변경 기록

[합성 사례 DEMO-100](case-100.json) · [저장소 홈](../README.md)

세 대회가 같은 합성 입력과 버전 개념을 공유한다. 예제의 구간은 양 끝을 포함하며 공통 식별체계를 가정한다. 결과는 기대값이다. 각 작품은 독립적으로 실행하고, 공유한 자산과 행사 중 추가한 기능을 제출 시 구분한다.

| 날짜 | 가설 | 다음 실험 |
|---|---|---|
| 2026-12-21 | 통화 중 정정 후 과거 확인이 새 내용에 잘못 적용될 수 있다 | 중간 발화·끼어들기·단절을 재생하고 실제 통화와 비교 |

방향을 바꿀 때는 이전 가설, 관찰한 반례, 선택한 대안과 검증 버전을 이 표에 추가한다.
