import {animate, keyframes, state, style, transition, trigger} from "@angular/animations";
import {ElementRef} from "@angular/core";
import {Observable} from "rxjs";

export interface IGridEditCellConfig {
   statusApi?:string,
   personApi?:string,
}
export type GridCellDropdownPositionX = 'start' | 'end';
export type GridCellDropdownPositionY = 'above' | 'below';
export type ExtractTypeFromSelection<T> = NonNullable<T>;
export const gridEditCellAnimations: {
    readonly transformPanel: any;
    readonly fadeInCalendar: any;
} = {
    /** Transforms the height of the datepicker's calendar. */
    transformPanel: trigger('transformPanel', [
        transition(
            'void => enter-dropdown',
            animate(
                '120ms cubic-bezier(0, 0, 0.2, 1)',
                keyframes([
                    style({opacity: 0, transform: 'scale(1, 0.8)'}),
                    style({opacity: 1, transform: 'scale(1, 1)'}),
                ]),
            ),
        ),
        transition(
            'void => enter-dialog',
            animate(
                '150ms cubic-bezier(0, 0, 0.2, 1)',
                keyframes([
                    style({opacity: 0, transform: 'scale(0.7)'}),
                    style({transform: 'none', opacity: 1}),
                ]),
            ),
        ),
        transition('* => void', animate('100ms linear', style({opacity: 0}))),
    ]),
    /** Fades in the content of the calendar. */
    fadeInCalendar: trigger('fadeInCalendar', [
        state('void', style({opacity: 0})),
        state('enter', style({opacity: 1})),
        transition('void => *', animate('120ms 100ms cubic-bezier(0.55, 0, 0.55, 0.2)')),
    ]),
};
export declare type fnFilter<D> = (date: D | null) => boolean;
export interface GridEditCellSelectionModelChange<S> {
    /** New value for the selection. */
    selection: S;
    /** Object that triggered the change. */
    source: unknown;
    /** Previous value */
    oldValue?: S;
}
export interface GridEditCellEvent<D> {
    value: D;
    event: Event;
}
export interface GridEditCellControl<D> {
    getStartValue(): D | null;
    min: D | null;
    max: D | null;
    disabled: boolean;
    filter: fnFilter<D>;
    getConnectedOverlayOrigin(): ElementRef;
    getOverlayLabelId(): string | null;
    stateChanges: Observable<void>;
}

