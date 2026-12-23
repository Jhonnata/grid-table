import {GridColumnType} from '../config.table';
import {TemplateRef} from '@angular/core';

/** Icon for comment, activity or details columns. SVG templates can use let-row and let-column="column". */
export interface GridDetailIcon {
  /** CSS classes for an icon font, for example "fa-solid fa-clock". */
  class?: string;
  /** Angular template containing an SVG or another icon component. Takes precedence over class. */
  template?: TemplateRef<any>;
}

export interface IStatus {
  id?: string;
  guid?: string;
  name: string;
  status: IStatusOption[];
}

export interface IStatusOption {
  guid: string;
  text: string;
  value?: string | null;
  class?: string | null;
  style?: string | null;
}

export interface IGridRow {
  [key: string]: any;

  id?: string;
  guid?: string;
  comments?: any[];
  open?: boolean;
  error?: boolean;
}

export interface IGridColumn {
  /** Identificador único para o campo desta coluna */
  field: string;

  /** Texto exibido como cabeçalho da coluna */
  text: string;
  /** Texto de ajuda opcional exibido pelo ícone de informação no cabeçalho. */
  headerDescription?: string;

  /** Define se a coluna pode ser usada para ordenação. Padrão: false */
  sort?: boolean;
  /** Campo enviado ao servidor ao ordenar. Útil quando `valueGetter` é calculado no cliente. */
  sortField?: string;

  /** Definição interna do identificador da coluna */
  columnDef: string;

  /** Tipo de dados que a coluna representa */
  type: GridColumnType;

  /** Optional icon for comment, activity and details headers and cells. */
  icon?: GridDetailIcon;

  /** Indica se a coluna é editável. Padrão: false */
  editable?: boolean;
  /** Disable activity logging for a sensitive column. Comments can still be persisted. */
  trackActivity?: boolean;

  /** Permite replicar o valor para todas as linhas */
  bulkUpdate?: boolean;

  /** Endpoint opcional associado a valores dinâmicos da coluna */
  endpoint?: string;

  /** Classe CSS adicional aplicada à coluna */
  class?: string;

  /** Informações opcionais relacionadas ao estilo da coluna */
  styleOptions?: IGridColumnStyleOptions;

  /** Configuração de largura da coluna */
  width?: string;
  /** Permite desabilitar o redimensionamento desta coluna. */
  resizable?: boolean;
  /** Limites de redimensionamento em pixels (padrão: 30–1200). */
  minWidth?: number;
  maxWidth?: number;

  /** Alinhamento horizontal da célula. Padrão: 'left' */
  align?: 'left' | 'center' | 'right';

  /** Alinhamento vertical da célula. Padrão: 'middle' */
  valign?: 'top' | 'middle' | 'bottom';

  /** Define se a coluna deve ser fixa na tabela */
  sticky?: boolean;
  showCollapse?: boolean;

  /** Configuração do texto do rodapé da coluna */
  footer?: string;
  options?: any;
  list?: any;
  /** Função opcional para renderizar uma célula customizada */
  cell?: (element: IGridRow,column?:IGridColumn) => string;
  /**
   * Calcula o valor bruto da célula a partir da linha. Colunas calculadas são
   * somente leitura e são recalculadas após qualquer atualização imutável da linha.
   */
  valueGetter?: (element: IGridRow, column: IGridColumn) => any;
}

export interface IGridContextMenu {
  label: string;
  icon?: string;
  action: (row: IGridRow) => void;
  disabled?: (row: IGridRow) => boolean;
  submenu?: IGridContextMenu[];
}

/** Interface para centralizar configurações relacionadas ao estilo da coluna */
export interface IGridColumnStyleOptions {
  styleConfig?: any | string;
}

export interface IGridColumnResizePayload {
  column: IGridColumn;
  width: number;
  parentRow?: IGridRow | null;
}

export interface IGridSubSelectionPayload {
  parentRow: IGridRow;
  selectedRows: IGridRow[];
}

export interface IGridItemChangePayload<T = any> {
  element: IGridRow;
  newValue: T;
  column: IGridColumn;
  scope?: 'screen' | 'server';
}

export interface IGridStatusChangePayload {
  element: IGridRow;
  newStatus: boolean;
  column: IGridColumn;
  scope?: 'screen' | 'server';
}

export interface IGridCellPersistRequest<T = any> {
  rowId: string | number | null;
  field: string;
  value: T;
  column: IGridColumn;
  row: IGridRow;
  parentRow?: IGridRow | null;
  previousValue?: T;
}

export type GridPersistMethod = 'patch' | 'put' | 'post';
export type GridPersistBatchMode = 'cell' | 'row';
export type GridPersistBodyMode = 'columns' | 'row' | 'patch';

/** @deprecated JSON Patch is supported only by the legacy persist-config path. Prefer GridRemoteConfig with partial JSON PATCH. */
export type GridPersistPatchOp = {
  op: 'add' | 'remove' | 'replace' | 'move' | 'copy' | 'test';
  path: string;
  value?: any;
  from?: string;
};

export type GridPersistArgs = {
  rowId: string | number | null;
  field: string;
  value: any;
  column: IGridColumn;
  rowSnapshot: IGridRow;
  parentRow?: IGridRow | null;
  previousValue: any;
};

export type GridPersistOpsInput =
  | GridPersistPatchOp[]
  | ((args: GridPersistArgs) => GridPersistPatchOp[]);

export interface GridPersistConfig {
  method?: GridPersistMethod;
  batchMode?: GridPersistBatchMode;
  endpoint?: string | ((args: GridPersistArgs) => string);
  appendId?: boolean;
  patchPath?: string | ((args: GridPersistArgs) => string);
  /** @deprecated Legacy JSON Patch option. New remote adapters send partial JSON objects. */
  patchTests?: boolean | GridPersistOpsInput;
  /** @deprecated Legacy JSON Patch option. New remote adapters send partial JSON objects. */
  patchOps?: GridPersistOpsInput;
  bodyMode?: GridPersistBodyMode;
  body?: any | ((args: GridPersistArgs) => any);
  headers?: Record<string, string>;
}

