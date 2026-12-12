import { AomiWidget } from '@aomi-labs/widget';
import '@aomi-labs/widget/styles.css';

type Props = {
  baseUrl?: string;
  agent?: string;
  apiKey?: string;
  rpcUrl: string;
};

/** Guest Solana-devnet embed. No Para/Privy provider, no required API key. */
export default function AomiChat({ baseUrl, agent, apiKey, rpcUrl }: Props) {
  return (
    <AomiWidget
      agent={agent}
      baseUrl={baseUrl}
      theme="dark"
      height="100%"
      width="100%"
      className="dark"
      walletFamilies={['solana']}
      showSidebar={false}
      showHeader={false}
      persistThread={false}
      features={{ library: false, theme: false, activity: false }}
      controlBarProps={{ hideModel: true, hideSafety: true }}
      clientOptions={apiKey ? { apiKey } : undefined}
      wallets={{
        evm: false,
        solana: {
          wallets: ['phantom', 'solflare'],
          networks: [
            {
              id: 'solana:devnet',
              label: 'Solana Devnet',
              cluster: 'solana:devnet',
              rpcHttpUrl: rpcUrl,
              isDefault: true,
            },
          ],
        },
      }}
    />
  );
}
