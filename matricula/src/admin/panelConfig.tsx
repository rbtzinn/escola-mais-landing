import { createContext, useContext } from 'react';
import { CONFIG, type Config } from '@/config';

/**
 * Configuração da modalidade aberta no painel. O painel (/admin) mostra o Integrado ou o
 * Subsequente conforme o seletor; as partes que dependem da modalidade leem daqui, não do CONFIG
 * do endereço.
 */
export const PanelConfig = createContext<Config>(CONFIG);

export const usePanelConfig = () => useContext(PanelConfig);
