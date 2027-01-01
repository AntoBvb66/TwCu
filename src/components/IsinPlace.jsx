import React from 'react';
import { continent } from '../utils/isinMap';

export const Place = ({ x, y }) => (x === null || x === undefined ? '–' : <span className="hs-num">{x}|{y} <small>K{continent(x, y)}</small></span>);

export const When = ({ o, format }) => <span className="hs-num">{format.time(o.an1)}{o.an2 > o.an1 && ` – ${format.hour(o.an2)}`}</span>;
