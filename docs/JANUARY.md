# Second Count · January handoff

[실행 브랜치](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027/tree/work/january) · [확정 설계](BLUEPRINT.md) · [요구사항](../REQUIREMENTS.md) · [공식 규정](https://twilio.devpost.com/rules) · [화면 기준](https://github.com/hibi89/hackathon-command-center-2026/blob/63c22334c6e1370ff495f55121ae59fa105208ce/docs/FRONTEND_DESIGN_STANDARD.md)

## 웹에서 첫 메시지로 복사

> 이 저장소에서 work/january의 최신 HEAD와 docs/JANUARY.md, HANDOFF.md, REQUIREMENTS.md, docs/BLUEPRINT.md를 확인해. main에서 새로 만들지 마. 아래 표에서 아직 증거가 없는 첫 과제 한 건을 골라 현재 동작을 재현하고 실제 코드와 회귀 시험까지 끝내. 이미 통과하면 근거를 남기고 다음 미해결 항목을 선택해. 외부 권한이 필요한 부분만 NOT_RUN으로 남기고 독립 과제로 넘어가. 작업 브랜치를 기준으로 PR을 만들고 실제 변경, 실행 명령과 결과, 남은 한 가지를 보고해. 배포·결제·실통화·최종 제출은 별도 승인 전 실행하지 마.

## 시작과 복구

2026-12-26 기준 문서 원점은 `e93555d121084ebb28f201e28fc0ae251c1c7658`. [오늘의 소스](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027/tree/work/january/voice)는 기존 합성 실행본의 별도 가져오기다. 반입 시각은 최초 개발 시각을 증명하지 않는다. 현재 대회 출품은 미완료다.

1. 웹 환경에서 브랜치를 직접 선택한다. 원격 쓰기가 없으면 파일 경로와 적용 가능한 diff, 시험 명령을 반환한다. 읽기·실행·푸시 여부를 구별한다.
2. 로컬은 새 복제본에서 아래를 실행한다. 기존 작업 폴더에서는 먼저 미커밋 변경과 다른 작업자의 PR을 확인한다. 원격이 없으면 실행 브랜치 링크로 이동한다. Node 24 기준이다.

```sh
git clone -b work/january https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027.git
cd Twilio-Voice-AI-Hackathon-2027
git status --short --branch
git rev-parse HEAD
git switch -c task/t1-first-check
cd voice && npm ci --ignore-scripts --no-audit --no-fund && npm test
```

3. 다음 회차에는 새 복제 대신 깨끗한 work/january에서 최신 원격을 fast-forward로 받고 과제별 새 브랜치를 쓴다. PR 대상은 **work/january**다. main 병합은 승인 후 진행한다. 소스가 없으면 main에서 대체 구현을 만들지 않는다.
4. 짧은 세션은 재현 입력·테스트·카피·접근성·문서 한 묶음, 긴 세션은 아래 ★의 경계 문제부터 맡는다. 한도 직전에는 부분 작업을 자체 브랜치에 보존하고 실패한 명령과 다음 재현 단계까지 남긴다.

## Second Count · Track 1

실행 위치는 voice/다. 예전 demo/relay-check의 relay/는 초기 비교본이다. 두 경로를 덮어 합치지 않는다. Node 24와 npm를 확인한다. 의존성은 잠금 파일 그대로 설치한다. **반입 기준**은 로컬 합성 시험 88개 통과, 실패·생략 0이다. 실제 번호, 외부 모델, 실통화와 재발신 복구는 NOT_RUN이다.

### T1 ★ · 뒤늦은 Yes가 어떤 질문에 묶이는가

voice/server.mjs → dialog.mjs → intent.mjs와 binding.test.mjs, boundary.test.mjs, window.test.mjs, relay.test.mjs부터 읽는다. 아래 입력을 로컬 WebSocket과 대화 계층에서 따로 실행한다. 처음에 깨지는 조건 하나를 재현하고 최소 수정 후 npm test를 다시 돌린다.

| 순서 | 합성 입력 | 관찰해야 할 상태 |
|---|---|---|
| 1 | New shipment | v1 제안만 존재, 실물 24개 추가 금지 |
| 2 | Interrupt → 늦은 Yes | v1 무효, 저장 0 |
| 3 | Same boxes → 새 질문 완료 전 구판 응답 | 새 질문에 대한 유효한 확인 없이 저장 0 |
| 4 | 새 질문 재생 완료 → 새 Yes | 정정 검토 요청 1건. 재고 변경 0 |
| 5 | Yes 반복, 부분 전사, 늦은 분류 응답 | 첫 요청 이외 추가 기록 0 |

실제 공급자가 제공하는 이벤트와 내부 생성 버전을 구분한다. 음성의 Yes 자체에는 질문 ID가 없다. 발화 순서와 재생 경계가 불확실하면 다시 질문한다. 중단·취소·30초 경계·지연된 분류를 섞고 타이머 순서도 바꾼다. 분류기는 승인 권한이 없다.

### T2 ★ · 끊김과 저장 응답 유실

- queue.mjs, review.mjs, coverage.mjs, restart.test.mjs, linked.test.mjs를 대조한다. 시험별 별도 임시 TRAINING_DB를 사용한다. 운영 DB를 테스트에 연결하지 않는다.
- 저장 직전 연결 종료, 저장 성공 후 응답 유실, 중복 콜백, 재시작 및 동시 확인을 구분한다. 기존 결과부터 조회한다. 일치하면 원래 결과 1건을 반환하고 불일치·조회 불가 시 보류한다. 새 통화가 이전 미확정 동의를 이어받으면 실패다. 합성 업무 식별자 연결과 실제 재발신을 구별한다.
- 기본 서버의 session 경로와 선택적인 trainingDesk 경로를 별도로 검사한다. 실제 경로에서 입증 전까지 통화 간 복구 보장을 주장하지 않는다. 원문 대화, 실제 전화번호, 서명 헤더, 토큰은 출력하지 않는다.

### T3 · 실제 동작을 보여 주는 연습 화면

voice/Second-Count.html에서 안내를 5단계 진행한다. 현재 질문, 무효 사유, 검토 요청 건수를 연결해 보여준다. Lose the reply는 별도 메모리 실험으로 표시한다. rehearsal.html, rehearsal.js, scene.css 등 원본 수정 후 voice에서 node build-rehearsal.mjs를 실행하고 산출물 차이와 버튼, 작은 화면, 키보드, 재시작을 확인한다. 실통화와 연습을 혼동시키지 않는다. 음성 경로에 ORBIT을 넣지 않는다.

### T4 ★ · 실제 통화 점검

1. 1월 초부터 크레딧 메일·코드 적용·남은 잔액·번호·심사위원 수신 제약을 각각 확인한다. 본인 인증과 지급은 다르다. 비용 발생 가능성이 있으면 통화나 구입 전에 멈춘다.
2. 서버 비밀 저장소에서만 PUBLIC_ORIGIN(HTTPS), TWILIO_NUMBER(E.164), TWILIO_AUTH_TOKEN을 설정한다. node preflight.mjs는 값이 빠지면 종료 2가 정상이며 통신 성공을 검증하지 않는다. 외부 모델 설정은 기본 비활성. 동의 없이 발화를 외부로 전달하지 않는다.
3. 승인된 환경에서 npm start, 기본 127.0.0.1 포트 8080 앞 TLS 프록시, 전화번호의 수신 POST /incoming → ConversationRelay → WSS /relay를 연결한다. 원래 URL과 서명 및 업그레이드 헤더를 보존한다. 검사 우회 금지. [Twilio 안내](https://www.twilio.com/docs/voice/conversationrelay)로 실제 이벤트를 확인한다.
4. 1/15까지 실제 기기에서 동의한 참가자와 합성 대화를 검증하는 것이 목표다. T1의 순서와 저장 건수, 중단·복구·종료를 대조한다. 응답 지연과 서버 처리 시간을 구별한다. 실패하면 원인과 실제 미검증 범위를 남기고 공개 가능하다고 표시하지 않는다.

### T5 · 심사 인계

1/23 제출 목표. 영문 실행 안내, 공개 소스·필수 자산, 루트 MIT LICENSE와 별도 자산 고지, GitHub About 라이선스 인식, 실제 테스트 번호와 심사 접근성을 확인한다. 제출 저장소의 기본 브랜치에서 코드가 보이도록 승인 후 통합한다. [Devpost](https://twilio.devpost.com/)에 Track 1, 사용한 번호, 제품 설명, 코드 URL, 실제 기기 통화가 보이는 공개 YouTube 링크를 넣는다. 3분 미만 권장. 전용 대회 번호만 제출 양식에 기입하고 개인 연락처 노출은 피한다. 심사 종료까지 운영 가능성 및 비용을 확인한다.

## 기록과 출고

- [공식 규정](https://twilio.devpost.com/rules) 기준 제출 기간은 **한국시간 2026-12-02 02:00 ~ 2027-01-26 10:00**. 2027-02-17 10:00까지 심사용 무료 접근을 유지하고 실제 일정 변경을 제출 직전에 다시 확인한다. 기간 전 프로젝트는 기간 안의 실질적인 변경과 원래 상태를 영문으로 설명한다. 일일 커밋 수나 연속 활동 일수는 별도 조건으로 가정하지 않는다.
- 변경 전에 실패 사례나 사용자 문제를 남기고 해결 코드와 회귀 시험을 함께 커밋한다. PR에는 전후 SHA, 실행 환경, 동일 입력의 실제 차이, 검증 한계를 기록한다. 문서·기존 코드 반입·영상 편집은 기능 개발과 구별한다. 날짜 조작, 빈 커밋, 기존 이력 재작성은 하지 않는다.
- 매번 **HANDOFF.md 맨 위**에 아래 한 줄을 추가한다. 구현 SHA는 구현 커밋 뒤 PR 본문이나 후속 기록에 넣는다. 긴 로그와 원본 미디어는 공개 저장소에서 제외한다.

```text
KST 날짜 | 과제 | base → 구현 SHA 또는 PR | 변경 파일 | 재현 입력 → 기대/관측 | 명령·환경·PASS/FAIL/NOT_RUN | 남은 위험 | 다음 파일과 첫 행동
```

- 제품 첫 화면에서 입력 변경 → 판단 이유 → 다음 행동 → 복구를 실제 크기와 좁은 폭에서 무음으로 확인한다. 색 외 상태명, 키보드, 초점 복귀, 읽기 순서까지 본다. 기본 테마와 별도로 초록색 버전을 만들지 않는다. 시연은 합성 자료를 쓰고 영어로 준비한다. 영상방에 직접 보내지 말고 사용자에게 경로·장면·한계·필요 대사 전달문을 제공한다.
- 자체 IL LABS ML·QE는 범위 밖이다. 도메인 시험과 제품에 필수인 AI는 유지한다. 기존 증거를 삭제하거나 점수로 환산하지 않는다. 검증 안 된 완료율은 UNASSESSED. 키, 통화 원본, 개인 식별 정보, 내부 디자인, 다른 작품의 파일은 커밋하지 않는다.
- 외부 검증 통과 후에만 실제 출시 커밋과 영문 README·제출 링크를 대조한다. 영상 업로드·참가 등록·출품을 별도로 기록한다. 제출 후에는 접수 표시와 URL을 보관한다. 실패 시 이전 검증 커밋으로 되돌리는 revert PR을 만들고 동일 시험부터 다시 실행한다.
