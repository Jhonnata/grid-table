# Cell Types (Grid Table)

O `nifty-grid-table` suporta renderização e edição por **tipo de coluna** via registro (`GridCellTypeDefinition`).

## Onde fica

- Contratos e provider: `libs/shared-ui/src/lib/components/grid-table/cell-types/grid-cell-types.ts`
- Registry (resolver por `column.type`): `libs/shared-ui/src/lib/components/grid-table/cell-types/grid-cell-type-registry.service.ts`
- Tipos padrão (text, status, person, currency, switcher, comment, date): `libs/shared-ui/src/lib/components/grid-table/cell-types/provide-default-grid-cell-types.ts`

## Como funciona

- **Renderização**: `GridTemplateCell` resolve o renderer pelo `column.type`.
- **Edição**:
  - Grid principal: `GridCellEditorService` resolve o editor pelo `column.type` (abre no dblclick).
  - Sub-grid: `niftyGridEditCell` (`GridEditCellDirective`) resolve o editor pelo `column.type` (abre no dblclick).

## Como adicionar um novo tipo

1. Crie um componente renderer (ex.: `grid-foo-cell`).
2. (Opcional) Crie um componente editor (ex.: `grid-foo-cell-editor`) que emite `gridCell.selectedValue.emit({ value, field })`.
3. Registre via provider:

```ts
import {provideGridCellTypes} from 'libs/shared-ui/src/lib/components/grid-table/cell-types/grid-cell-types';

@Component({
  // ...
  providers: [
    ...provideGridCellTypes([
      {
        type: 'foo',
        renderer: GridFooCell,
        editor: GridFooCellEditor,
        mapRendererInputs: (ctx) => ({ value: ctx.displayValue }),
      },
    ]),
  ],
})
export class MinhaFeatureComponent {}
```

## Tipo `date`

- Renderer: `libs/shared-ui/src/lib/components/grid-table/grid-template-cell/grid-date-cell.ts`
- Editor: `libs/shared-ui/src/lib/components/grid-table/grid-edit-cell/grid-date-cell-editor.component.ts`
- Persistência: por padrão, salva no formato BR (`DD/MM/YYYY`).
  - Override: `column.options.storageFormat` (Moment.js), ex.: `YYYY-MM-DD`.
- Display: por padrão, renderiza em `DD/MM/YYYY`.
  - Override: `column.options.displayFormat` (Moment.js).
- Input (popup): por padrão usa `column.options.inputFormat ?? column.options.storageFormat ?? DD/MM/YYYY` e aplica máscara.

## Tipo `status`

- Persistência: por padrão salva `status.value` quando existir (fallback: `status.guid`).
  - Forçar: `column.options.statusStorageKey = 'value' | 'guid'`.
- Admin (edição no popup): habilite com `column.options.canEditStatusList = true` (ou `statusAdmin = true`).
