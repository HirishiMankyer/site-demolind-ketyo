import { entregarImagem } from '../../../../../lib/mundoImg';
export async function GET(_, { params }) { const { id } = await params; return entregarImagem('mundo_retratos', id); }
