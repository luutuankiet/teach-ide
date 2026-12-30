// What every page of the exercise home gets.
import type { HomeData } from '../../src/home/data';
import type { FromHome, PageView } from '../../src/home/messages';

export type PageProps = {
  data: HomeData;
  /** This page's own view, as it last saved it, maybe by an older version: check each field. */
  view: PageView;
  setView: (view: PageView) => void;
  send: (message: FromHome) => void;
};
