# Exemplo de configuração comercial de cursos

Abra `http://localhost:4300/#pricing-demo` ou use **Configuração de valores** no topo da demo.

## Fluxos disponíveis

- Processo seletivo, filtros de modalidade/situação/grupo e seleção parcial de cursos.
- Tabela principal de cursos com currículos na sub-table.
- Aside com valores, planos, convênios, composição dos cálculos, vínculos de unidades e atividades.
- Grupos de unidades e vínculos individuais, exclusões, preço padrão e exceções em lote.
- Um currículo com **800 polos** e duas exceções; grupos sobrepostos são deduplicados.
- Parâmetros compartilhados de reajuste, parcela sem desconto, convênios e financiamentos.
- Simulador de taxa implícita (RATE/TAXA).
- Estados **Rascunho**, **Em andamento** e **Publicado**.
- Publicação com snapshot de parâmetros, valores e vínculos. **Criar revisão** volta a rascunho e mantém a última publicação disponível para conferência/exportação.
- Prévia paginada e exportação CSV com as 17 colunas da LY_CUST, inclusive seleção parcial e filtro de unidade/convênio/plano.
- Criação de cursos e currículos, observações persistentes e histórico de alterações/publicações.

Os exemplos de preços são inspirados nas planilhas fornecidas. As unidades adicionais são demonstrativas. Os registros originais dos outros exemplos da demo são preservados na migração do banco.

## Fórmulas verificadas

Referência: planilha `VALORES (NOVO PLANO DE PAGAMENTO) - Presenciais 2026`, abas `PARAMETROS` e `CAPITAL`.

| Campo | Cálculo |
| --- | --- |
| I: Geral anterior | Entrada por currículo ou exceção da unidade |
| F: parcela sem desconto | `I * (1 + grossUpRate)`; valor inicial de B5: `0.587143492` |
| G: desconto unidade | `F - I` |
| H: Geral atual | `I * (1 + annualAdjustment)`; B4 começa em `0` |
| Empresa conveniada | `H - I * 0.10` (B8 usa o Geral anterior) |
| Ex-aluno | `H - H * 0.15` (B7) |
| Concluinte | `H - H * 0.20` (B6) |
| Demais convênios | `H * (1 - desconto)` |
| Financiamento | `PMT(taxaMensal, parcelasFinanciadas, -(mensalidadeDaCategoria * parcelasBase))` |
| Taxa implícita | Equivalente a `RATE(24, -406.5, 655.32 * 12)` no simulador de parâmetros |

O cálculo mantém a precisão intermediária. A apresentação e a saída monetária utilizam duas casas com arredondamento meio-para-par. Os totais são calculados com a prestação não arredondada, como nas fórmulas da planilha.

A composição da LY_CUST também foi conferida no `Gerador.java` do projeto de referência, principalmente nas linhas 973–1008: `K = descontoUnidade + descontoEspecial + parcelaFinal`, `J = K * 5`, `Q = K * parcelasFinanciadas / duração`, `P = Q * 5`, `O = Q - K`. A exceção de semestre com quatro parcelas para EAD de dez meses está contemplada. Os tratamentos de outras famílias de planilhas do gerador não fazem parte dos dados deste exemplo.

As regras de desconto pertencem ao currículo e são aplicadas sobre o valor-base vigente de cada unidade. Na consulta de uma unidade, a matriz fica somente leitura; a alteração de seu Geral anterior é feita na aba Unidades.

## API do exemplo

O JSON Server existente hospeda as coleções `pricingProcesses`, `pricingCourses`, `pricingOffers`, `pricingGroups`, `pricingUnits` e `pricingEvents`. A API de negócio usa o prefixo `/pricing`; os acessos diretos às coleções são bloqueados para impedir contornar as regras de publicação.

| Método e rota | Função |
| --- | --- |
| `GET /pricing/bootstrap?processId=...` | Processos, cursos, currículos, grupos e contadores |
| `PATCH /pricing/processes/:id` | Salvar regras compartilhadas |
| `POST /pricing/courses` | Criar curso |
| `POST /pricing/offers` | Criar currículo em rascunho |
| `GET/PATCH /pricing/offers/:id` | Consultar/salvar configuração |
| `POST /pricing/offers/:id/simulate` | Calcular um rascunho sem persistir |
| `GET /pricing/offers/:id/matrix` | Matriz de valores, com `unitId` e `source=published` opcionais |
| `GET/PUT /pricing/offers/:id/units` | Consulta paginada e gravação dos vínculos |
| `PATCH /pricing/offers/:id/unit-overrides` | Aplicar exceções ou restaurar o padrão |
| `POST /pricing/offers/:id/status` | Rascunho ↔ Em andamento |
| `POST /pricing/offers/:id/publish` | Validar e publicar snapshot |
| `POST /pricing/offers/:id/revision` | Abrir revisão da última publicação |
| `POST /pricing/processes/:id/publish` | Publicar currículos dos cursos selecionados |
| `GET /pricing/offers/:id/events` | Histórico |
| `POST /pricing/offers/:id/notes` | Acrescentar observação |
| `POST /pricing/rate` | Calcular taxa implícita |
| `GET /pricing/preview` | Página de registros expandidos |
| `GET /pricing/export` | CSV gerado na API |

Atualizações levam a `revision` recebida na leitura. Uma revisão obsoleta retorna `409`. Currículos publicados rejeitam edição até a criação de uma revisão. Percentuais, valores, identificadores, planos e vínculos são validados na API. O processo de publicação exige pelo menos uma unidade e planos ativos/compatíveis. A proteção local do servidor da demo permanece ativa; esta API exemplifica regras de negócio e não implementa autenticação de produção.

## Executar e validar

No workspace `COMPONENTS`:

```powershell
npm.cmd run serve:grid-table-api
npm.cmd run serve:grid-table-demo -- --port=4300
npm.cmd run test:grid-table:pricing
```

O seed adiciona apenas coleções ausentes. Os testes financeiros usam valores armazenados na planilha (por exemplo CAPITAL!F96:W96) e uma amostra da LY_CUST. O teste de navegador executa a API de negócio em um banco temporário isolado, valida persistência após recarga, publicação/revisão, 800 unidades, exceções, parâmetros, CSV e uso em tela de 390 px. As capturas ficam em `tmp/grid-table-validation/pricing`.
