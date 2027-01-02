import { entregarImagem } from '../../../../../lib/mundoImg';

// Imagem de um lugar do Mundo: só para quem pode ver o lugar (rascunho só para a Equipe)
export async function GET(_, { params }) { const { id } = await params; return entregarImagem('mundo_locais', id); }
