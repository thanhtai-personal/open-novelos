import { useEffect, useState } from 'react';
import { aiCreditsService } from '@/modules/ai-credits/services/ai-credits.service';
import { aiCredentialsService } from '@/modules/authoring/services/ai-credentials.service';
import { useUiLanguage } from '@/shared/i18n/ui-language';

type Provider = 'openai' | 'anthropic';

export function useAiProjectCredentialSettings(
  projectId: string,
  localProjectId?: string,
) {
  const { t } = useUiLanguage();
  const [keys, setKeys] = useState<Record<Provider, string>>({ openai: '', anthropic: '' });
  const [configured, setConfigured] = useState<Record<Provider, boolean>>({ openai: false, anthropic: false });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Provider | ''>('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let current = true;
    setLoading(true);
    void aiCreditsService.getProjectCredentialStatus(projectId)
      .then((status) => { if (current) setConfigured(status.configured); })
      .catch((error) => { if (current) setNotice(error instanceof Error ? error.message : 'AI_CREDENTIAL_STATUS_FAILED'); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [projectId]);

  async function save(provider: Provider) {
    const apiKey = keys[provider].trim();
    if (!apiKey) {
      setNotice(t('Nhập API key trước khi lưu.', 'Enter an API key before saving.'));
      return;
    }
    setBusy(provider);
    setNotice('');
    try {
      await aiCreditsService.saveProjectCredential(projectId, provider, apiKey);
      if (localProjectId) aiCredentialsService.clear(localProjectId, provider);
      setConfigured((current) => ({ ...current, [provider]: true }));
      setKeys((current) => ({ ...current, [provider]: '' }));
      setNotice(t('API key đã được mã hóa và lưu cho project Cloud.', 'The API key was encrypted and saved for this Cloud project.'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'AI_CREDENTIAL_SAVE_FAILED');
    } finally {
      setBusy('');
    }
  }

  async function remove(provider: Provider) {
    setBusy(provider);
    setNotice('');
    try {
      await aiCreditsService.deleteProjectCredential(projectId, provider);
      if (localProjectId) aiCredentialsService.clear(localProjectId, provider);
      setConfigured((current) => ({ ...current, [provider]: false }));
      setKeys((current) => ({ ...current, [provider]: '' }));
      setNotice(t('Đã xóa API key của provider này.', 'The provider API key was deleted.'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'AI_CREDENTIAL_DELETE_FAILED');
    } finally {
      setBusy('');
    }
  }

  return { keys, setKeys, configured, loading, busy, notice, save, remove };
}
