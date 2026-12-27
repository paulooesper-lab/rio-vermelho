# 🦈 Rio Vermelho

Algo grande subiu o Amazonas.

Jogo 3D no navegador em que você é um tubarão-branco solto no Rio Amazonas, ou o barco **Tucuxi**, do Boto Vida, tentando sedá-lo.

## ▶️ [Jogar agora](https://paulooesper-lab.github.io/rio-vermelho/)

Feito para computador, com teclado e mouse. São uns 45 MB, então a primeira carga pode demorar um pouco.

## Modos

- **Modo Tubarão**: 8 missões, dos primeiros peixes até afundar o Tucuxi, com uma missão especial no hotel de selva Ariaú Towers.
- **Modo Tucuxi**: 4 missões para proteger as comunidades e sedar o tubarão.
- **Nado livre**: sem missões.

O tubarão cresce em 3 tamanhos conforme come e afunda barcos. Os pontos somam entre partidas e desbloqueiam 4 tubarões novos.

## Controles

| Tubarão | |
|---|---|
| W / S | nadar / frear |
| A / D ou mouse | virar |
| Espaço / C | subir / descer |
| Shift | arrancada |
| Clique ou F | morder |
| W + Shift + Espaço na superfície | saltar |

| Tucuxi | |
|---|---|
| W / S | motor |
| A / D | leme |
| Mouse e clique | mirar e atirar o dardo |
| F | apito |
| R | filmar |

**Tab** mapa · **V** câmera · **M** som · **Esc** pausa

## Rodar no seu computador

Na pasta do jogo:

```
python -m http.server 8600
```

Depois abra http://localhost:8600.

## Feito com

[Three.js](https://threejs.org) r158 e JavaScript puro, sem etapa de build. Modelos 3D gerados no Tripo.
