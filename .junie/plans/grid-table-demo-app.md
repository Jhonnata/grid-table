---
sessionId: session-261109-210038-vhv0
---

# Requirements

### Overview & Goals
A grid-table é uma biblioteca Angular (sem app executável). O objetivo é permitir **rodar e testar o componente `nifty-grid-table` localmente**, dentro do workspace Nx `COMPONENTS`, com um app de demonstração mínimo e dados fictícios.

### Scope
**In scope**
- Novo app Nx `grid-table-demo` em `COMPONENTS/grid-table-demo`.
- Dependências de dev para servir um app Angular.
- Uma página com `nifty-grid-table`, colunas e linhas de exemplo.
- Comando `npx nx serve grid-table-demo`.

**Out of scope**
- Alterar o código da biblioteca, exceto correções mínimas se o app não compilar.
- Backend real. As chamadas a `environment.api` ficam apontando para localhost.
- Testar os outros componentes, como datepicker e select-box.

### User Stories
- Como desenvolvedor, quero rodar `nx serve` e ver a grid no navegador, para testar o componente sem um app externo.

### Functional Requirements
- `npx nx serve grid-table-demo` sobe o servidor em `http://localhost:4200`.
- A página exibe a grid com cabeçalhos, linhas de exemplo, ordenação e paginação.
- `npx nx build grid-table` continua funcionando.

# Technical Design

### Current Implementation
- `COMPONENTS` é um workspace Nx 23 com Angular 21. Ele tem `nx.json`, `tsconfig.base.json` e `node_modules`, e o `package.json` só tem scripts `build` para bibliotecas.
- `grid-table/project.json` tem só o target `build` (`@nx/angular:ng-packagr-lite`). A entrada é `grid-table/src/index.ts`, que exporta `GridTableComponent`, `directives` e `grid-interfaces`.
- A lib é autocontida. Tem `src/environment.ts`, `src/shared-core`, `src/select-box` e `src/datepicker`. O README fala em `@nifty/shared-core`, mas o código importa por caminho relativo.
- `GridTableComponent` é standalone, seletor `nifty-grid-table`. Inputs: `columns` (obrigatório), `data`, `theme`, `endpoint`, `enable-cell-navigation`, `persist-cell` e outros. Ele já provê seu próprio `GridTableStore` e serviços de tipos de célula.
- `IGridColumn` exige `field`, `text`, `columnDef` e `type` (`GridColumnType`, em `src/lib/config.table.ts`).

### Key Decisions
- **App separado `grid-table-demo`** no workspace, em vez de transformar a lib em app. Assim o target `build` da lib não muda.
- **Executor `@nx/angular:application`** (esbuild, via `@angular/build`) e `@nx/angular:dev-server`, o padrão do Angular 21.
- **Importar a lib por caminho relativo** (`../../grid-table/src/index`) ou por alias no `tsconfig.base.json`. Isso evita precisar compilar a lib antes de servir.
- **Dados fictícios locais**, sem backend.

### Proposed Changes
- Gerar o app com `npx nx g @nx/angular:application grid-table-demo --standalone --routing=false --style=scss`, ou criar os arquivos à mão se o gerador não rodar.
- Instalar `@angular/build`, `@angular/platform-browser-dynamic` (se necessário) e `@angular/cli` como devDependencies, mais `@angular/localize` se a lib exigir. Também `bootstrap` ou o CSS exigido pela lib, se faltar estilo.
- `grid-table-demo/src/main.ts`: `bootstrapApplication` com `provideHttpClient()`, `provideAnimations()` e `provideZoneChangeDetection()`.
- `grid-table-demo/src/app/app.ts`: componente standalone que importa `GridTableComponent` e declara `columns: IGridColumn[]` e `rows: IGridRow[]` de exemplo. Os valores de `type` vêm de `GridColumnType`.
- Template: `<nifty-grid-table [columns]="columns" [data]="rows" />`.
- Adicionar o script `"serve:grid-table-demo": "nx serve grid-table-demo"` no `package.json` do workspace.

### File Structure
- Novo: `COMPONENTS/grid-table-demo/{project.json,tsconfig.app.json,src/index.html,src/main.ts,src/styles.scss,src/app/app.ts}`.
- Alterado: `COMPONENTS/package.json` (devDependencies e script) e, se for usar alias, `COMPONENTS/tsconfig.base.json`.

### Risks
- `environment.ts` define `apiUrl`, mas o código usa `environment.api`. Pode dar erro de tipo no build. Mitigar com uma correção mínima no arquivo.
- A lib pode depender de CSS global, ícones do Material ou do ngx-bootstrap. Mitigar importando esses estilos em `styles.scss` e `index.html`.
- O Node v26 é muito novo. Pode haver incompatibilidade com o Nx ou o Angular 21; se ocorrer, usar o Node LTS.
- As chamadas HTTP de células de status e pessoa falham sem backend. Usar apenas tipos de coluna simples no exemplo.

# Testing

### Validation Approach
- Rodar `npx nx build grid-table-demo` e conferir que compila sem erro.
- Rodar `npx nx build grid-table` para garantir que a lib continua compilando.
- Subir `npx nx serve grid-table-demo` em segundo plano e verificar que responde em `http://localhost:4200`.

### Key Scenarios
- A página abre e exibe os cabeçalhos e as linhas de exemplo.
- Ordenação e paginação funcionam nas colunas marcadas.

### Edge Cases
- Erros de console por chamadas HTTP sem backend não devem quebrar a renderização.

### Test Changes
- Nenhum teste novo. Os specs existentes da lib (`grid-table.datasource.spec.ts`, `grid.store.spec.ts`) não são alterados.

# Delivery Steps

### ✓ Step 1: Criar o app grid-table-demo no workspace
O workspace COMPONENTS tem um app Angular `grid-table-demo` que compila e serve uma página vazia.

- Instalar as devDependencies necessárias para servir apps (`@angular/build`, `@angular/cli` e o que faltar) no `COMPONENTS/package.json`.
- Gerar o app com `@nx/angular:application`, ou criar à mão `project.json`, `tsconfig.app.json`, `src/index.html`, `src/main.ts`, `src/styles.scss`.
- Configurar `bootstrapApplication` com `provideHttpClient()` e `provideAnimations()`.
- Adicionar o script `serve:grid-table-demo` ao `package.json` do workspace.
- Validar com `npx nx build grid-table-demo`.

### ✓ Step 2: Renderizar nifty-grid-table com dados de exemplo
A página do app mostra a grid com colunas e linhas fictícias.

- Criar `grid-table-demo/src/app/app.ts`, standalone, importando `GridTableComponent` da lib (caminho relativo ou alias no `tsconfig.base.json`).
- Declarar `columns: IGridColumn[]` (`field`, `text`, `columnDef`, `type`, `sort`) usando os valores de `GridColumnType` de `grid-table/src/lib/config.table.ts`.
- Declarar `rows: IGridRow[]` com cerca de 20 linhas fictícias.
- Usar `<nifty-grid-table [columns]="columns" [data]="rows" />`.
- Importar os estilos globais exigidos pela lib (Material, ngx-bootstrap) em `styles.scss`.

### ✓ Step 3: Corrigir problemas de compilação e validar a execução
`nx serve grid-table-demo` sobe sem erros e a grid renderiza no navegador.

- Corrigir o descompasso `environment.api` x `apiUrl` em `grid-table/src/environment.ts`, se o build falhar.
- Ajustar paths, estilos ou providers que faltarem.
- Rodar `npx nx build grid-table` para confirmar que a lib continua compilando.
- Subir `npx nx serve grid-table-demo` e verificar a resposta em `http://localhost:4200`.
- Documentar os comandos de execução em `grid-table/README.md`.

### ✓ Step 4: Ajustar expansão, bordas e células de status
A sub-table ocupa um container próprio alinhado à área visível, com toolbar contida; bordas e conectores se aproximam do Monday e as células de status voltam ao preenchimento e à dobra no hover.

- Envolver o conteúdo expandido em `.ngt-detail-inner` e marcar a linha aberta.
- Usar container queries para manter a sub-table e sua toolbar dentro da área visível da grid.
- Mover a borda de destaque para a primeira célula e alinhar conectores das sub-tables.
- Restaurar a aparência de status em célula inteira e a dobra no hover.
- Validar builds da biblioteca e do demo e conferir captura com sub-table aberta.

### ✓ Step 5: Corrigir sub-table, scroll, colunas fixas, responsividade e tornar o grid-table 100% standalone
A grid-table e a sub-table funcionam de forma totalmente autônoma (`<grid-table />` ou `<nifty-grid-table />`), sem depender de CSS ou componentes externos, com conectores e paginação corrigidos, rolagem do mouse fluida, colunas fixas dinâmicas e layout responsivo.

- Corrigir os conectores da sub-table (sem falha no cabeçalho e finalizando na curva da última linha) e descolar a paginação da sub-table e da tabela principal.
- Liberar a rolagem vertical da roda do mouse (`wheel`) sobre a sub-table e a tabela principal.
- Corrigir o posicionamento dinâmico (`left`) e `z-index` das colunas fixas (`sticky`) na tabela e na sub-table, e ajustar a responsividade em telas menores.
- Incorporar o editor/modal de comentários (`comment`) e embutir todo o CSS de overlays, modais, paginação, switches, inputs, selects, datepicker e ícones diretamente nos componentes da biblioteca `grid-table`, além de suportar o seletor `<grid-table />`.
- Validar que o `grid-table-demo` funciona sem folhas de estilo externas do Nifty/Bootstrap/ícones e verificar visualmente no navegador headless.