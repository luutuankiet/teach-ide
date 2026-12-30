// An invented roadmap with 150 steps: 10 parts, each with 4 topics, each topic with 2 or 3 skills. Some titles are long.
import type { Roadmap } from '../src/lib/web/src/lib/roadmap.ts';

export function bigRoadmap(): Roadmap {
  const nodes: object[] = [];
  const step = (id: string, title: string, kind: string, order: number, more: object = {}) => nodes.push({ id: `mill.${id}`, title, kind, order, ...more });
  for (let part = 0; part < 10; part++) {
    step(`p${part}`, `Part ${part + 1}`, 'milestone', part);
    for (let topic = 0; topic < 4; topic++) {
      const id = `p${part}.t${topic}`;
      const title = topic === 2 ? `Grain ${part}.${topic} and how to keep it dry through a long and wet winter` : `Grain ${part}.${topic}`;
      // Every third topic comes after the topic two places before it, so that the line passes other boxes.
      step(id, title, 'topic', topic, { parent: `mill.p${part}`, blurb: 'Which grain to use, and why.', ...(topic === 3 ? { prereqs: [`mill.p${part}.t1`] } : {}) });
      const skills = topic === 0 || topic === 3 ? 3 : 2;
      for (let skill = 0; skill < skills; skill++) step(`${id}.s${skill}`, skill === 1 ? 'Tell good flour from old flour by hand' : `Skill ${skill}`, 'skill', skill, { parent: `mill.${id}` });
    }
  }
  return { id: 'mill', title: 'Mill', summary: 'From field to flour.', version: 1, nodes } as unknown as Roadmap;
}
