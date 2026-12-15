# PORT SHIFT · 포트 시프트

[게임 플레이](https://portshift.j1n.uk)

부산항, 평택항, 인천항, 요코하마항, 싱가포르항, 로테르담항에서 화물을 채우고 크레인으로 컨테이너를 쌓는 한국어 브라우저 게임입니다.

![부산항](public/art/pus.webp)

## 플레이

- **항구 선택**에서 작업장을 고르세요. 양옆 화살표로도 바꿀 수 있습니다.
- **게임 시작**으로 두 작업을 이어서 진행하거나 연습 모드에서 개별 작업을 선택하세요.
- **화물 적재**에서 화물을 끌어 놓거나 화물과 바닥 칸을 차례로 누르세요. 화물을 회전해 빈칸을 모두 채우세요. 이미 놓은 화물은 눌러서 꺼낼 수 있습니다.
- **컨테이너 쌓기**에서 목표 칸에 맞춰 화면을 누르세요. 중심을 맞추면 100점을 얻습니다. 세 번 놓치면 적재 점수를 유지한 채 쌓기를 다시 시작할 수 있습니다.
- 키보드로는 숫자 키로 화물을 고르고 방향키와 Enter로 배치합니다. R은 회전, Ctrl/Cmd + Z는 되돌리기, H는 힌트, Space는 크레인 내리기, Esc는 일시 정지입니다.

적재는 추가 배치 1회당 50점, 힌트 1회당 100점을 차감합니다. 쌓기는 평균 정확도를 1,000점으로 환산하고 실수 1회당 60점을 차감합니다. 미션 점수는 두 작업의 평균입니다. 700점부터 별 2개, 900점부터 별 3개입니다. 항구별 최고 점수와 설정은 같은 브라우저에만 보관합니다.

## 로컬 실행

게임은 HTML, CSS, JavaScript로 만들었습니다. 별도의 의존성 설치나 빌드는 필요 없습니다. Python 3로 정적 파일을 제공하고 Node.js 22 이상으로 테스트할 수 있습니다.

```sh
python3 -m http.server 8080 --directory public --bind 127.0.0.1
# http://127.0.0.1:8080
node --test
```

## 배포

Cloudflare Workers Static Assets를 사용합니다. 설정은 [cloudflare.config.ts](cloudflare.config.ts)에 있습니다. 본인 환경에 복제할 때는 Worker 이름과 도메인을 변경하세요. 인증한 Cloudflare CLI에서 대상 계정을 확인한 뒤 아래 명령을 실행합니다.

```sh
cf deploy public --dry-run
cf deploy public
```

## 제작 자료

- [항구 배경과 제작 프롬프트](docs/art.md)
- [검은고딕 / Black Han Sans](https://github.com/google/fonts/tree/main/ofl/blackhansans) · [SIL Open Font License 1.1](public/fonts/OFL.txt)
- 로고와 게임 요소는 SVG·CSS로 구성하고, 효과음과 배경 음악은 Web Audio로 합성합니다.
