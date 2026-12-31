import { useRef } from 'react';
import { Box, FilledButton, Flex, OutlinedButton, Typography } from '@neo4j-ndl/react';
import { CypherEditor } from '@neo4j-cypher/react-codemirror';

import { PROMPT_HINT } from '../lib/ui-strings';
import { canRunQuery } from '../lib/query-eligibility';
import type { CypherFilePicker } from '../lib/cypher-file';
import { useIsMobile } from '../hooks/useIsMobile';
import './cypher-editor.css';

interface Props {
  query: string;
  filePicker: CypherFilePicker;
  fileRevision: number;
  onQueryChange: (q: string) => void;
  onRun: (text: string) => void;
  engineReady: boolean;
  running: boolean;
  // Past executed inputs, newest first; drives the editor's up/down REPL recall.
  history: string[];
}

export function QueryPanel({
  query,
  filePicker,
  fileRevision,
  onQueryChange,
  onRun,
  engineReady,
  running,
  history,
}: Props) {
  const isMobile = useIsMobile();
  // CypherEditor debounces onChange by 200ms, so `query` state can lag behind
  // what the user just typed. Read the live doc from CodeMirror when running.
  // Opening a file remounts the editor; ignore any pending change from the old one.
  const editorRef = useRef<CypherEditor | null>(null);
  const canInteract = !running && engineReady;

  const currentText = (fallback: string): string => {
    const view = editorRef.current?.editorView?.current;
    return view ? view.state.doc.toString() : fallback;
  };

  const runNow = (text: string) => {
    if (canRunQuery(engineReady, running, text)) onRun(text);
  };

  return (
    <Box
      as="section"
      borderRadius="lg"
      className="n-shrink-0 n-flex n-flex-col n-gap-3 n-p-4 n-border n-border-neutral-border-weak n-bg-neutral-bg-weak"
    >
      <Box
        className="n-w-full relate-cm relate-cm-min3"
        style={isMobile ? { maxHeight: '35dvh', overflow: 'auto' } : undefined}
      >
        <CypherEditor
          key={fileRevision}
          ref={editorRef}
          value={query}
          onChange={(text, update) => {
            if (update.view === editorRef.current?.editorView?.current) onQueryChange(text);
          }}
          onExecute={runNow}
          history={history}
          newLineOnEnter
          lineWrap
          theme="dark"
          placeholder={PROMPT_HINT}
        />
      </Box>
      {filePicker.error && (
        <div role="alert">
          <Typography variant="body-small" className="n-text-danger-text">{filePicker.error}</Typography>
        </div>
      )}
      <Flex flexDirection="row" gap="8" justifyContent={isMobile ? 'space-between' : 'flex-end'}>
        <OutlinedButton
          onClick={filePicker.onOpen}
          isDisabled={filePicker.disabled}
          size={isMobile ? 'small' : 'medium'}
        >
          Open Cypher file
        </OutlinedButton>
        <FilledButton
          onClick={() => runNow(currentText(query))}
          isDisabled={!canInteract}
          isLoading={running}
          size={isMobile ? 'small' : 'medium'}
        >
          {isMobile ? 'Run' : 'Run  (⌘⏎)'}
        </FilledButton>
      </Flex>
    </Box>
  );
}
