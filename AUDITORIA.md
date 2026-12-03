# Auditoria de desempenho, segurança e utilização

Data: 11/11/2026. Escopo: biblioteca `grid-table`, demo Angular, subtabelas, comentários/atividades e dependências do workspace `COMPONENTS`.

## Segurança

### Correções aplicadas

| Achado | Correção / evidência |
| --- | --- |
| Cache de catálogos compartilhava respostas para o mesmo endpoint mesmo com credenciais diferentes. | A chave passa a incluir os headers resolvidos e normalizados, inclusive com `cacheKey` explícito. Teste com dois Bearer tokens confirma requisições e dados separados. |
| Chaves de escopo de histórico/preferências podiam colidir com delimitadores presentes nos identificadores. | Histórico usa tupla JSON para o cache em memória; preferências codificam cada segmento de sua chave local. Testes verificam usuários/tabelas com `:` e `\|`. |
| Histórico remoto podia consultar/gravar sem ID de linha ou do pai. | Operações são bloqueadas antes do HTTP, com erro recuperável no painel. |
| Respostas malformadas ou explicitamente pertencentes a outro item eram aceitas no histórico. | Validação do envelope e dos campos de escopo retornados, preservando o estado anterior em caso de erro. A validação no cliente não substitui autorização no servidor. |
| Registro automático poderia persistir valores de colunas sensíveis no navegador. | Adicionados `rowDetails.localStorage: false` e `column.trackActivity: false`. O primeiro desativa leitura/gravação do fallback; não apaga dados previamente armazenados. |
| Utilitário `setRangeValue` escrevia prefixo/valor/sufixo via `innerHTML`. | Alterado para `textContent`. Não foram encontrados chamadores desse utilitário no fluxo atual da tabela. |

Os testes no Chrome usam valores com `<img onerror=...>` em células, autores, comentários e atividades, verificando que são exibidos literalmente e não criam elementos executáveis. A revisão não encontrou uso de `eval`, `new Function` ou `bypassSecurityTrust` no código da biblioteca pesquisado.

Os serviços `GridCatalogService`, `GridColumnListCatalogService` e `GridStatusCatalogService` expõem `clear()` para cancelar consultas e invalidar caches. Em trocas de sessão/tenant com autenticação adicionada por interceptor, o host deve limpar esses caches e recriar as tabelas.

### Dependências

Auditoria executada pelo npm sobre o lockfile real do workspace:

| Severidade | Antes | Após correções compatíveis |
| --- | ---: | ---: |
| Crítica | 2 | 0 |
| Alta | 8 | 0 |
| Moderada | 30 | 26 |
| Baixa | 2 | 0 |
| Total de ocorrências na árvore | 42 | 26 |

Atualizações incluem Angular CLI/build `21.2.29`, Vitest `4.1.12`, Vite `7.3.7` e Undici `7.30.1`. O override de Undici está restrito à família 7.x. O lockfile registra as versões instaladas. As ocorrências moderadas restantes derivam de `glob` e `minimatch`, propagadas nas ferramentas Angular CLI/Nx/npm. As sugestões automáticas remanescentes incluem mudanças de major e até downgrade de Nx; exigem avaliação de compatibilidade do workspace.

Artefatos em `../tmp/grid-table-validation/`: `npm-audit.json`, `npm-audit-plan.json`, `npm-audit-fix.json`, `npm-audit-after.json`.

### Limitações confirmadas

- **A API JSON Server da demo não tem autenticação/autorização de usuários.** A auditoria obteve `200` ao consultar cursos sem Authorization e `201` ao criar uma atividade temporária com autor informado pelo cliente. O registro de teste foi removido. O novo inicializador limita a escuta a `127.0.0.1` e rejeita `Origin`/`Host` externos; uma API de produção ainda deve autorizar acesso a cada linha e determinar o autor a partir da sessão autenticada.
- O histórico local é JSON legível por scripts da mesma origem. Não é um log inviolável nem armazenamento criptografado. As opções de desativação descritas acima permitem evitar essa persistência em telas sensíveis.
- O arquivo global `C:\nvm4w\nodejs\npm.ps1` contém texto não executável. A auditoria utilizou `node .../npm-cli.js`; o launcher `npm.cmd` está disponível como alternativa no PowerShell.

### API de demonstração: concorrência e exposição

No teste integrado foi observado um PATCH com resposta de sucesso seguido de GET com o valor antigo. A CLI do JSON Server beta.15 observa o arquivo e usa um booleano para identificar gravações; gravações concorrentes podem liberar esse sinal enquanto outra ainda está em curso, permitindo recarregar um snapshot antigo. Também foi confirmado que a CLI escutava em `::` (todas as interfaces), apesar do texto de ajuda indicar localhost.

`grid-table-demo/server/start.mjs` passa a usar a aplicação REST do JSON Server com uma única instância LowDB, sem observador de arquivo, e socket explicitamente ligado ao loopback. Um teste específico (`test:grid-table:api`) exercita 40 gravações concorrentes em registro/histórico e a rejeição de origens/hosts externos. Alterações manuais no arquivo do banco exigem reiniciar a API.

Resultado: **40 gravações confirmadas**, com os 20 campos e as 20 atividades preservados. Origem externa e Host inesperado retornaram **403**; origem local retornou **200**. A escuta foi conferida em `127.0.0.1:3000`.

## Desempenho

- Base REST: 100 mil cursos, com paginação; são verificados 20 registros no DOM da tabela remota e 10 na subtable aberta.
- Histórico sintético: 2.000 atividades. Antes do ajuste eram renderizadas 2.000 entradas; a abertura da aba levou aproximadamente 340 ms no baseline local.
- Agora o painel renderiza inicialmente 100 atividades e 100 comentários, com carregamento visual adicional em blocos. O histórico permanece completo em memória; isso limita o DOM, não o tamanho da resposta HTTP.
- A gravação local de uma ação de comentário foi reduzida a uma serialização, incluindo sua atividade, em vez de gravar o histórico repetidamente.
- O teste de ciclos abre/fecha o painel 20 vezes, mede heap após coleta de lixo e verifica remoção de painéis e backdrops. A medição é localizada e não equivale a prova de ausência de vazamentos em qualquer aplicação hospedeira.

Os resultados numéricos do navegador ficam em `audit-browser-before.json`, `audit-browser.json` e `benchmark-results.json`, em `../tmp/grid-table-validation/`.

| Histórico de 2.000 atividades | Antes | Depois |
| --- | ---: | ---: |
| Entradas renderizadas inicialmente | 2.000 | 100 |
| Abertura da aba no ensaio local | 340 ms | 116 ms |

Nesse ensaio, a renderização inicial utilizou 95% menos entradas e a abertura foi aproximadamente 66% mais rápida. Após 20 ciclos de abrir/fechar, não restaram painéis/backdrops; a variação de heap após GC foi de aproximadamente +0,48 MiB. Os tempos são amostras do ambiente local, não percentis de produção.

O build de produção da demo passou, com bundle inicial de 1,39 MB bruto e transferência estimada pelo Angular em 260,58 kB.

Benchmark final com a API ajustada e 100 mil cursos: **748 ms** até interação, **696 ms** para edição com atividade + PATCH e **20 linhas / 280 células** no DOM da tabela remota. A medição usa a demo em desenvolvimento e a API local.

## Utilização

- Expansão da subtable por botão nativo, Enter/Espaço, `aria-expanded` e associação ao detalhe via `aria-controls`.
- Tab usa a navegação nativa. Setas e Enter/F2 mantêm a navegação/edição da grade; eventos de botões e grids filhos não abrem o editor do pai.
- Pesquisa reage a `input`, incluindo colagem sem pressionar Enter. A pesquisa da subtable possui nome acessível próprio.
- Paginação identifica a página atual com `aria-current`.
- Preservados os cenários de edição, comentários, histórico, seleção, filtros, ordenação, redimensionamento, erros/retry e persistência após recarga.

## Reprodução

Resultados finais: **114 testes automatizados**, **25 cenários remotos**, **6 cenários de persistência**, **18 combinações de layout**, auditoria XSS/teclado/ciclos de painel e teste de concorrência/limites da API passaram. Builds da biblioteca e da demo (desenvolvimento e produção) passaram.

Com demo em `4300` e JSON Server em `3000`, a partir de `COMPONENTS`:

```powershell
npm.cmd run test:grid-table:audit
npm.cmd run test:grid-table:api
npm.cmd run test:grid-table:remote
npm.cmd run test:grid-table:details
npm.cmd run test:grid-table:layout
npm.cmd run benchmark:grid-table
node node_modules/nx/dist/bin/nx.js test grid-table --output-style=static
```

O teste de auditoria usa respostas adversariais isoladas no navegador, sem gravá-las na API. Os testes remotos de edição restauram os dados alterados e removem os registros de histórico que criaram.
