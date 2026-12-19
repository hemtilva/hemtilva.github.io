import {useState} from 'react';
import type {PartId} from './content';

type Run = (action: string, arg?: string) => void;

const BUTTONS: Record<Exclude<PartId, 'bloom'>, {lead: string; actions: [string, string][]}> = {
  ksm: {
    lead: 'Two processes, ten pages',
    actions: [['scan', 'Merge duplicates'], ['write', 'Write to a page'], ['reset', 'Reset']],
  },
  kube: {
    lead: 'Break the cluster',
    actions: [['vxlan', 'Block traffic'], ['route', 'Drop a route'], ['mtu', 'Shrink the MTU']],
  },
  market: {
    lead: 'Run the attack',
    actions: [['mean', 'Against the mean'], ['median', 'Against the median']],
  },
  portal: {lead: 'Follow a question', actions: [['ask', 'Ask something']]},
};

export function Controls({id, run, status}: {id: PartId; run: Run; status: string}) {
  const [word, setWord] = useState('kernel');
  return (
    <div className="controls">
      {id === 'bloom' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run('check', word);
          }}
        >
          <label htmlFor="word">Try a word</label>
          <div className="row">
            <input id="word" value={word} maxLength={24} autoComplete="off" onChange={(e) => setWord(e.target.value)} />
            <button type="submit">Check</button>
            <button type="button" onClick={() => run('add', word)}>Add</button>
          </div>
        </form>
      ) : (
        <>
          <p className="lead">{BUTTONS[id].lead}</p>
          <div className="row">
            {BUTTONS[id].actions.map(([action, text]) => (
              <button key={action} type="button" onClick={() => run(action)}>{text}</button>
            ))}
          </div>
        </>
      )}
      <p className="status" role="status">{status}</p>
    </div>
  );
}
