import { Fragment, useMemo } from 'react';
import { parseChatMarkup, type ChatInline } from '@/ui/lib/chat-markup';
import { cn } from '@/ui/lib/cn';

function Inline({ nodes }: { nodes: readonly ChatInline[] }) {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={index}>{node.text}</Fragment>;
      case 'code':
        return (
          <code key={index} className="rounded bg-foreground/10 px-1 font-mono text-[0.9em]">
            {node.text}
          </code>
        );
      case 'link':
        return (
          <a
            key={index}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className="break-all underline underline-offset-2"
          >
            <Inline nodes={node.children} />
          </a>
        );
      case 'strong':
        return (
          <strong key={index} className="font-semibold">
            <Inline nodes={node.children} />
          </strong>
        );
      case 'em':
        return (
          <em key={index}>
            <Inline nodes={node.children} />
          </em>
        );
      case 'del':
        return (
          <del key={index}>
            <Inline nodes={node.children} />
          </del>
        );
    }
  });
}

/** A chat message with its formatting (bold, lists, links…) shown as the customer sees it. */
export function ChatText({ text, className }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseChatMarkup(text), [text]);
  return (
    <div className={cn('space-y-1.5 break-words', className)}>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return (
            <p key={index} className="font-semibold">
              <Inline nodes={block.children} />
            </p>
          );
        }
        if (block.type === 'list') {
          const List = block.ordered ? 'ol' : 'ul';
          return (
            <List
              key={index}
              start={block.ordered ? block.start : undefined}
              className={cn('space-y-0.5 pl-5', block.ordered ? 'list-decimal' : 'list-disc')}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inline nodes={item} />
                </li>
              ))}
            </List>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                <Inline nodes={line} />
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
