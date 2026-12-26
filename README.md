# Twilio · 통화 중 정정이 오래된 승인을 만났을 때

**Second Count** · Node 24 · Open **voice/Second-Count.html** for the offline rehearsal. For automated tests run `cd voice`, `npm ci --ignore-scripts --no-audit --no-fund`, then `npm test`. [English setup](voice/README.md). Live calling has not been verified.

> [1월 이어서 개발 · Second Count](docs/JANUARY.md) · [실행 코드 브랜치](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027/tree/work/january) · 첫 과제 **T1**. 이 브랜치의 [voice 실행 안내](voice/README.md)를 함께 읽는다.

> 2026-12-26 · 자체 ML 분석 엔진과 IL LABS Quality Engine(QE)은 설계·구현·검수·발표 범위에서 제외한다. 일반 회귀 시험과 대회 필수 기술은 유지한다.

## 확정 구성 · 2026-12-25

발신자가 새 물량이라고 말한 뒤 같은 상자라고 정정한다. 이전 질문에 뒤늦게 도착한 동의가 새 버전을 확정하지 못하게 한다.

**검증 설계** — 제품별 테스트에서 끼어들기, 지연 응답, 재연결 순서를 바꿔 시험한다. 음성 경로에 ORBIT을 추가하지 않는다.

**다음 검증** — 실통화에서 질문 버전과 최종 확인을 대조한다. 연결이 끊겨도 확인된 수정 요청은 한 번만 저장해야 한다. 텍스트 연습은 별도 기록한다.

[Design](docs/BLUEPRINT.md) · [Portfolio](https://github.com/hibi89/hackathon-command-center-2026/blob/main/projects/SOVIA.md) · [Engine scope](https://github.com/hibi89/IL-LABS-SOVIA/blob/main/docs/ENGINE-SCOPE.md)

Interrupt a live call, correct a claim, and see exactly which version was saved.

**[현재 설계도 · Working design](docs/BLUEPRINT.md)** · [공통 시험 예제](docs/case-100.json)

2026-12-21 · 설계 단계. 첫 시연 후보와 전환 기준을 문서화했습니다. 구성은 확정했고 출품 전 검증은 남아 있습니다.

---

## 초기 비교 후보 · 전화로 방문 일정을 조율하는 AI 비서

[Twilio Voice AI Hackathon](https://twilio.devpost.com/) · Track 1 · 개념 초안 · 구현 및 최종 검수 전

> “금요일 두 시에 와 주세요. 아, 잠깐만요. 세 시 이후로 바꿀게요.”

통화 중 손님이 말을 고쳐도 마지막으로 확인한 시간만 예약한다. 통화가 끝났을 때 손님과 담당자가 같은 예약 내용을 갖는 것이 목표다.

## 제안 흐름

```mermaid
flowchart TD
    A["고객 전화"] --> B["Twilio 실시간 음성 연결"]
    B --> C["방문 목적과 희망 시간 파악"]
    C --> D["모의 일정표에서 빈 시간 조회"]
    D --> E{"날짜와 시간을 읽고 재확인"}
    E -->|정정| C
    E -->|불명확| F["예약 보류 및 담당자 인계"]
    E -->|확인| G{"해당 시간 확보 성공?"}
    G -->|선점됨| D
    G -->|성공| H["접수 번호 안내 및 담당자용 요약"]
```

## 첫 시연과 검토 질문

가상 일정표에서 오후 2시를 3시로 정정한다. 확인 직전에 다른 예약이 들어오면 다음 빈 시간을 제안한다. 저장에 성공했을 때만 확정으로 안내한다.

- 고객이 설명 도중 끼어들거나 통화가 끊겨도 잘못된 예약이 남지 않을까?
- 심사위원의 실제 통화 경로와 체험 계정의 국가·기간 제한을 어떻게 검증할까?

전화 연결과 예약 처리 로직은 분리할 계획이다. 원음 저장 없이 가상 데이터로 시연한다. [대회 규정](https://twilio.devpost.com/rules)

## SOVIA 연동 설계 · 2026-12-24

**Twilio의 역할** — 통화 중 “24개가 더 있다”는 말을 “이미 센 상자다”로 정정하면 최종 확인한 내용과 버전만 기록한다. 독립 시연에서는 수량이 76개로 유지돼야 한다. 통화만으로 지급을 승인할 수 없다.

**공통 기반**은 Cognizant의 출처 대조와 Arbitrum의 승인 버전 확인이다. Twilio는 현장 확인이 필요할 때만 연결한다. 전화 연결이 없어도 자료로 확인된 건은 진행하고, 확인이 필요한 건은 보류한다.

### 구매 100개로 보는 연결 순서

| 단계 | 프로젝트 | 판단과 다음 단계 |
|---|---|---|
| 1 | [Cognizant](https://github.com/hibi89/Cognizant-Open-Agentic-Web-2027) | A 60개와 B 40개에서 24개가 겹친다. 확인된 수량은 76개다. |
| 2 | [Twilio](https://github.com/hibi89/Twilio-Voice-AI-Hackathon-2027) | 담당자가 같은 상자라고 정정한다. 부족한 24개는 C에서 조달하는 안을 만든다. |
| 3 | [Nebius · RuleLens](https://github.com/hibi89/Nebius-AI-Builder-2027) | 새 공급처 C에 적용할 조항을 찾아 필요한 검토와 근거를 제시한다. |
| 4 | [Arbitrum](https://github.com/hibi89/Arbitrum-Robinhood-Buildathon-2027) | 총액은 100만 원이지만 A·B 각 60만·40만 원에서 A·B·C 각 60만·16만·24만 원으로 바뀐다. 이전 승인을 차단하고 다시 승인을 받는다. |
| 5 | [MACHINE AGE · SOVIA](https://github.com/hibi89/Machine-Age-2027) | 검토 과정을 조율하고 승인된 최신 계획만 한 번 처리한다. |

같은 주문 번호 아래 근거, 배분표, 규정 버전을 함께 추적한다. 승인 후 어느 하나라도 바뀌면 실행을 멈추고 다시 검토한다. [합성 구매 예제](https://github.com/hibi89/Cognizant-Open-Agentic-Web-2027/blob/main/docs/case-100.json)는 시연용이며 실제 지급은 없다.

각 출품작은 다른 네 서비스 없이 자체 예제로 시연한다. 공통 예제와 기존 설계, 대회 기간에 새로 개발한 기능은 별도로 기록한다. 이 연동 계획은 구현 및 통합 검증 전이다.
