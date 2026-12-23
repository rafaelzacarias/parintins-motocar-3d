# Motocar Parintins

Um jogo de direção 3D arcade na ilha que se divide em duas todo mês de junho. Tu herdaste o motocar do teu avô: entrega gás de cozinha, leva a galera pro Bumbódromo, monta a tua máquina e vira o motocarreiro que carrega o Boi pra arena na noite do Festival.

*A 3D arcade driving game set in a stylised Parintins, the Amazon island that splits into red and blue every June. Inherit your grandpa's motocar, deliver propane, drive fans to the Bumbódromo, upgrade your machine and become the driver who carries the Ox into the arena on Festival night. Fully playable in English and Portuguese.*

![Desfile do Festival à noite, passageiros a caminho do Bumbódromo, drift na pista do aeroporto, tela inicial, arquibancada vermelha e trapiche da Francesa](docs/telas.jpg)

## Jogar / Play

**Direto no navegador / In your browser:** https://rafaelzacarias.github.io/parintins-motocar-3d/ (atualizado a cada push na `main`)

Para rodar localmente, precisa de [Node.js](https://nodejs.org) 20.19 ou mais novo e um navegador com WebGL 2.

```bash
npm install
npm run dev        # http://localhost:5173
```

Versão final: `npm run build` gera um site estático em `dist/`, que roda em qualquer hospedagem (GitHub Pages, itch.io, Netlify...). `npm run preview` serve essa versão localmente.

## Como funciona / The loop

1. **Pega um frete**: siga a linha no chão até um marcador, ou abra o *Zap do Frete* no celular.
2. **Carrega e dirige**: a carga é física. Corda velha + curva forte = botijão rolando na rua (dá pra voltar e pegar).
3. **Entrega e recebe**: rapidez, carga inteira, passageiro feliz e manobras aumentam o pagamento e as estrelas.
4. **Melhora o motocar** na Oficina do Seu Zeca: 11 peças, pinturas e buzinas. Cada uma muda a direção e o visual.
5. **Ganha fama**: cada nível libera um tipo de frete e uma missão da história, até a grande noite no Bumbódromo.

| Frete | O que muda |
| --- | --- |
| Gás de cozinha | Várias casas, carga que rola, musiquinha do caminhão do gás |
| Encomenda expressa | Leve e contra o relógio |
| Peixe e gelo | Perdem valor a cada segundo |
| Passageiros | Pedem drift, turbo e buzina no caminho e pagam gorjeta |
| Açaí | Derrama nas curvas |
| Racha | Corrida contra o Tonho Trovão, do boi contrário |
| Tour dos turistas | Paradas para foto, dirigindo macio |
| Mudança e alegorias | Carga alta e pesada que quer tombar o motocar |

## Controles / Controls

| Ação | Teclado | Controle | 
| --- | --- | --- |
| Acelerar / frear e ré | W S ou ↑ ↓ | RT / LT |
| Travar o acelerador (acelerar ou frear solta) | Q | direcional direita |
| Virar | A D ou ← → | Analógico esquerdo |
| Freio de mão (drift) | Espaço | RB |
| Turbo Guaraná | Shift | A |
| Interagir (segure para abastecer) | E | X |
| Buzina | H | B |
| Celular: fretes e mapa | Tab ou M | Select |
| Câmera / olhar para trás | C / V | Y / LB |
| Desvirar / voltar pra rua | R | R3 |
| Farol / rádio / modo foto | L / T / F | direcional cima: rádio |
| Pausa | Esc | Start |

No celular e no tablet os botões aparecem na tela, e a interface fica enxuta para deixar a rua livre: avisos curtos no canto, um de cada vez.

Cansou o dedão? Empurra o acelerador para cima até o cadeado e solta: ele fica travado. Um toque nele ou no freio destrava.

Ficou preso? Segure a ré: o motocar volta pelo caminho por onde entrou. Se nem assim, toque em **Volta pra rua** ou use **Pausa → Chamar o guincho**.

## Por dentro / Under the hood

TypeScript, [three.js](https://threejs.org), [Rapier](https://rapier.rs) e Vite. Os modelos, texturas, músicas e efeitos são todos gerados por código, sem arquivos baixados. A exceção são as fontes Bungee e Baloo 2 (licença OFL), que vêm do Fontsource.

| Pasta | Conteúdo |
| --- | --- |
| `src/world` | Planta da cidade (`layout.ts`), relevo, ruas, casas, marcos, rio, céu e floresta |
| `src/gfx` | O visual de gibi: luz chapada (`toon.ts`), contorno a nanquim (`ink.ts`), paleta (`materials.ts`), o construtor de malhas e os dois bois (`boi.ts` em 3D, `boiface.ts` em desenho) |
| `src/vehicle` | Física do motocar (`sim.ts`), ajuste das peças (`tune.ts`), carga solta (`cargobay.ts`) e modelos |
| `src/actors` | Trânsito, pedestres e torcida |
| `src/game` | Fretes, economia, história, ciclo do dia. Balanceamento em `data.ts` e `tune.ts` |
| `src/ui`, `src/audio`, `src/fx` | Interface, som sintetizado e efeitos |
| `dev/` | Bancadas para ver cada módulo isolado, por exemplo `/dev/motocar.html` |

```bash
npm test            # física, fretes e um robô que joga a campanha inteira sem abrir o navegador
npm run typecheck
node tools/shot.mjs --url /dev/map.html --out mapa.png   # captura de tela sem placa de vídeo
```

## Sobre a cidade / About the setting

O mapa é uma Parintins estilizada, não uma reprodução fiel: ruas, distâncias e lojas foram adaptadas para o jogo, e os personagens e comércios são inventados. Garantido e Caprichoso aparecem como homenagem ao Festival Folclórico de Parintins; este projeto não tem vínculo com as associações dos bois.
