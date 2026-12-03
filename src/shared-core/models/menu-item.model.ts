 3714
 import {INotify} from './notify.model';

export type RouterLink = string | '#';

export interface IMenuItem {
  guid?: string;
  title: string;
  icon: string;
  routerLink: RouterLink;
  items: IMenuItem[];
  notify?: INotify;
}
