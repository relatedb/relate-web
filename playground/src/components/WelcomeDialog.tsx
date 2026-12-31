import { Box, Dialog, FilledButton, Flex, OutlinedButton, TextLink, Typography } from '@neo4j-ndl/react';
import { CypherEditor } from '@neo4j-cypher/react-codemirror';

import { useIsMobile } from '../hooks/useIsMobile';
import type { CypherFilePicker } from '../lib/cypher-file';
import './cypher-editor.css';

interface Props {
  isOpen: boolean;
  seedScript: string;
  onRunSeed: () => void;
  isRunning: boolean;
  canRun: boolean;
  filePicker: CypherFilePicker;
}

export function WelcomeDialog({ isOpen, seedScript, onRunSeed, isRunning, canRun, filePicker }: Props) {
  const isMobile = useIsMobile();
  return (
    <Dialog
      isOpen={isOpen}
      hasDisabledCloseButton
      size={isMobile ? 'small' : 'medium'}
      onClose={() => {}}
    >
      <Dialog.Header>Welcome to the Relate Playground</Dialog.Header>
      <Dialog.Content>
        <Flex flexDirection="column" gap="16">
          <Typography variant="body-medium">
            Relate is an embedded graph database that can run anywhere. Great for agents & embedded use-cases.
            This playground bundles a WebAssembly build of Relate, running directly in your browser.
          </Typography>
          <Typography variant="body-medium">
            Want to use Relate from the CLI, Python, or in your own app? Check out the{' '}
            <TextLink href="https://relatedb.ai/docs/">documentation</TextLink>.
          </Typography>
          <Typography variant="body-medium">
            Load the sample data below, or open a .cypher file to start with an empty graph.
          </Typography>
          <Box
            borderRadius="md"
            className="n-border n-border-neutral-border-weak n-bg-neutral-bg-weak relate-cm"
            style={{ maxHeight: isMobile ? 224 : 300, maxWidth: '100%', overflow: 'auto' }}
          >
            <CypherEditor value={seedScript} theme="dark" readonly lineWrap />
          </Box>
          {filePicker.error && (
            <div role="alert">
              <Typography variant="body-small" className="n-text-danger-text">{filePicker.error}</Typography>
            </div>
          )}
        </Flex>
      </Dialog.Content>
      <Dialog.Actions>
        <OutlinedButton
          onClick={filePicker.onOpen}
          isDisabled={filePicker.disabled}
          style={isMobile ? { minHeight: 44 } : undefined}
        >
          Open Cypher file
        </OutlinedButton>
        <FilledButton
          onClick={onRunSeed}
          isDisabled={!canRun || isRunning}
          isLoading={isRunning}
          style={isMobile ? { minHeight: 44 } : undefined}
        >
          Load sample data
        </FilledButton>
      </Dialog.Actions>
    </Dialog>
  );
}
