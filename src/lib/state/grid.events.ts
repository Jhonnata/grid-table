import {type} from '@ngrx/signals';
import {eventGroup} from '@ngrx/signals/events';
import {SortDirection} from '../../sort/sort';
import {IGridRow} from '../interfaces/grid-interfaces';

export type GridQueryParams = Record<string, string | number | boolean | null | undefined>;

export const gridTableEvents = eventGroup({
  source: 'Grid Table',
  events: {
    stateHydrated: type<{state: Partial<GridTableEventState>}>(),
    resetRequested: type<void>(),
    loadRequested: type<{endpoint?: string; params?: GridQueryParams | null}>(),
    loadSucceeded: type<{data: IGridRow[]; totalItems: number}>(),
    loadFailed: type<{error: string}>(),
    filterChanged: type<{filter: string}>(),
    sortChanged: type<{column: string; direction: SortDirection}>(),
    paginationChanged: type<{page: number; itemsPerPage: number}>(),
    itemUpdated: type<{item: Partial<IGridRow>; elementId: string}>(),
    itemAdded: type<{item: IGridRow}>(),
    itemRemoved: type<{elementId: string}>(),
  },
});

export interface GridTableEventState {
  data: IGridRow[];
  filteredData: IGridRow[];
  renderedData: IGridRow[];
  loading: boolean;
  error: string | null;
  filter: string;
  sort: {column: string; direction: SortDirection};
  endpoint: string;
  params: GridQueryParams | null;
  pagination: {page: number; itemsPerPage: number; totalItems: number};
}

