# REQUIREMENTS — Twilio-Voice-AI-Hackathon-2027

> 2026-12-26 · 자체 ML 분석 엔진과 IL LABS Quality Engine(QE)은 설계·구현·검수·발표 범위에서 제외한다. 일반 회귀 시험과 대회 필수 기술은 유지한다.

[확정 설계](docs/BLUEPRINT.md)와 [실행·인수표](docs/JANUARY.md)를 함께 적용한다. 실통화 검증은 NOT_RUN이다.

| ID | 범위 | 인수 조건 |
|---|---|---|
| T1 | voice/dialog.mjs, server.mjs, *.test.mjs | 정정 전 질문에 대한 늦은 동의로 요청이 생기지 않는다. |
| T2 | voice/queue.mjs, review.mjs, server.mjs, 재시작 시험 | 저장 응답 유실 시 기존 결과를 대조한다. 다른 통화와 섞이지 않는다. |
| T3 | voice/Second-Count.html, rehearsal.js, scene.css, build-rehearsal.mjs | 실제로 바뀐 질문·확정·기록 건수를 시연하고 모의 범위를 표시한다. |
| T4 | voice/preflight.mjs, 배포 설정, 영문 실행 안내 | 실제 번호와 양방향 음성, 서명 검증, 심사 접근성 확인. |
| T5 | 공개 README·LICENSE·제출자료 | 실제 기기 영상과 코드 및 대회 번호를 대조한다. |
