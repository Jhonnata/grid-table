import {IGridRow} from '../interfaces/grid-interfaces';
import {GridRemoteHeadersSource} from '../remote/grid-remote.types';
import {Injector, Type} from '@angular/core';

export interface GridRowDetailsCustomTab {
  label: string;
  component: Type<unknown>;
  /** Entradas recebidas pelo componente quando o aside abre. */
  inputs?: Record<string, unknown> | ((row: IGridRow, parentRow?: IGridRow | null) => Record<string, unknown>);
  injector?: Injector;
}

export interface GridCommentItem {
  id: string;
  clientId?: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface GridActivityItem extends GridCommentItem {
  detail?: string;
  type: 'comment' | 'status' | 'assignment' | 'update';
  field?: string;
  oldValue?: unknown;
  newValue?: unknown;
}

/** GET collection, POST entry and DELETE collection/:id for comments. */
export interface GridDetailCollectionConfig {
  endpoint: string | ((row: IGridRow, parentRow?: IGridRow | null) => string);
  headers?: GridRemoteHeadersSource;
  /** Extra query parameters. tableKey, rowId and parentRowId are added automatically. */
  params?: Record<string, string | number | boolean>;
  queryBuilder?: (scope: GridDetailScope) => Record<string, string | number | boolean>;
  itemsPath?: string;
}

export interface GridDetailScope {
  tableKey: string;
  rowId: string;
  parentRowId: string;
}

export interface GridRowDetailsConfig {
  /** Stable storage/API namespace. Defaults to the grid's table-key. */
  storageKey?: string;
  author?: string | (() => string);
  /** Disable durable browser storage for sensitive screens; defaults to true. */
  localStorage?: boolean;
  comments?: GridDetailCollectionConfig;
  activities?: GridDetailCollectionConfig;
  /** Adiciona uma aba com um componente Angular ao aside de detalhes. */
  customTab?: GridRowDetailsCustomTab;
}
