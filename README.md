<p align="center"><img src="icon.png" width="120" alt="메모리 퍼즐 라이트"></p>

# 메모리 퍼즐 라이트

AI는 대화가 끝나면 다 잊어요. 메모리 퍼즐 라이트는 AI가 일하면서 정한 것, 고쳐 준 것, 내 선호를 이 PC의 md 파일에 남기고, 다음 대화에서 필요한 것만 꺼내 쓰게 해 주는 도구예요.

- 기억은 업무, 파일, 채널마다 md 파일 하나(조각)로 나눠 둬요. AI는 지금 일에 맞는 조각만 읽어서 토큰을 아끼고 답이 정확해져요.
- 기억은 내 PC의 `~/.memory-puzzle-lite` 폴더에만 있어요. 어디에도 보내지 않아요.
- 메모장으로 열어 직접 고쳐도 돼요.
- 같은 폴더를 Claude, Codex(GPT), Gemini에 연결하면 모든 AI가 같은 기억을 써요.
- 비밀번호, 카드 번호, API 키처럼 보이는 값은 남기지 않아요.

로콘이 회사에서 쓰는 [메모리 퍼즐](https://locon.kr)의 핵심만 떼어 공개한 버전이에요.

## 기억은 이렇게 남아요

```
~/.memory-puzzle-lite/
├─ INDEX.md            목차(자동)
├─ 늘 지킬 것.md        '항상', '앞으로는 늘'이라고 한 지침
├─ 견적서.md
├─ 고래축제 기획.md
└─ 카톡 단톡방.md
```

```markdown
# 견적서

- 2026-12-20 · 정한 것 · 견적서는 부가세 별도로 쓴다 `#a1b2c3`
- 2026-12-20 · 고친 것 · 회사명은 '(주)로콘'이 아니라 '주식회사 로콘'으로 쓴다 `#d4e5f6`
  > 대표님이 직접 고쳐 줌
```

## 설치

Node.js 18 이상이 필요해요. Claude 데스크톱은 Node가 들어 있어서 따로 깔 것이 없어요.

### Claude 데스크톱

1. [Releases](https://github.com/locon-team/memory-puzzle-lite/releases/latest)에서 `memory-puzzle-lite.mcpb`를 내려받아요.
2. 파일을 두 번 누르거나, Claude 데스크톱의 설정 > 확장 프로그램 화면에 끌어다 놓고 설치를 눌러요.
3. 새 채팅에서 "앞으로 보고서는 항상 개조식으로 써 줘. 기억해 둬"라고 말해 보세요.

### Claude Code

```bash
claude mcp add memory -s user -- npx -y github:locon-team/memory-puzzle-lite
```

### Codex (GPT)

`~/.codex/config.toml`에 더해요.

```toml
[mcp_servers.memory]
command = "npx"
args = ["-y", "github:locon-team/memory-puzzle-lite"]
```

### Gemini CLI

`~/.gemini/settings.json`에 더해요.

```json
{
  "mcpServers": {
    "memory": { "command": "npx", "args": ["-y", "github:locon-team/memory-puzzle-lite"] }
  }
}
```

윈도우에서 `npx`를 못 찾으면 `command`를 `npx.cmd`로 바꿔요. 내려받은 폴더에서 바로 쓰려면 `command`를 `node`, `args`를 `["<폴더>/src/cli.js"]`로 적어요.

ChatGPT와 Gemini 웹사이트는 내 PC의 폴더에 닿지 못해서 연결할 수 없어요.

## AI가 쓰는 도구

| 도구 | 하는 일 |
|---|---|
| `recall` | 기억 찾기. 비우면 늘 지킬 것, 조각 목록, 최근 기억 |
| `read_piece` | 조각 하나를 통째로 읽기 |
| `remember` | 기억 한 줄 남기기. 비슷한 옛 기억이 있으면 함께 알려 줌 |
| `update` | 기억 고치기 |
| `move` | 기억을 다른 조각으로 옮기기 |
| `forget` | 기억 지우기. 값이 바뀐 것이면 새 기억 id를 남김 |
| `restore` | 지운 기억 되살리기 |

지운 기억은 `.trash.md`에 남아서 언제든 되살릴 수 있어요. 기억 폴더를 바꾸려면 환경 변수 `MEMORY_PUZZLE_LITE_HOME`을 써요.

## 잘 쓰는 법

1. 일을 맡기기 전에 내가 일하는 방식(암묵지)을 AI와 인터뷰하듯 이야기해 남겨요.
2. 참고할 파일과 폴더를 AI가 알아서 찾을 수 있게 허락해요.
3. 두 번 이상 쓸 방식은 "이 방식 기억해 둬"라고 말해요.

## 개발

```bash
npm test            # 시험
npm run build       # dist/memory-puzzle-lite.mcpb 만들기
```

외부 패키지 없이 Node 표준 라이브러리만 써요.

## 라이선스

[PolyForm Noncommercial 1.0.0](LICENSE.md). 개인, 학교, 공공기관, 비영리 단체는 자유롭게 쓰고 고칠 수 있어요. 돈을 버는 데(판매, 유료 서비스, 회사 영업 업무 등) 쓰려면 로콘에 문의해 주세요: contact@locon.kr

Required Notice: Copyright (c) 2026 LOCON Inc. (https://locon.kr)
