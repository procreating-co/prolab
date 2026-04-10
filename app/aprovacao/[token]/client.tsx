'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { getVideoApprovalByToken, approveVideo, requestAlteracao, createInternalNotification } from '@/lib/services/migrations'
import type { VideoApproval } from '@/lib/services/migrations'

type ApprovalStatus = 'idle' | 'approved' | 'requested' | 'expired' | 'invalid'

export default function AprovacaoClient({ token }: { token: string }) {
  const [approval, setApproval] = useState<VideoApproval | null>(null)
  const [video, setVideo]       = useState<{ title?: string; delivery_file_url?: string } | null>(null)
  const [loading, setLoading]   = useState(true)
  const [status, setStatus]     = useState<ApprovalStatus>('idle')
  const [feedback, setFeedback] = useState('')
  const [showFeedback, setShowFeedback] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    async function load() {
      const appr = await getVideoApprovalByToken(token)
      if (!appr) { setStatus('invalid'); setLoading(false); return }
      if (appr.expires_at && new Date(appr.expires_at) < new Date()) { setStatus('expired'); setLoading(false); return }
      if (appr.approved === true) { setStatus('approved'); setApproval(appr); setLoading(false); return }
      setApproval(appr)

      // Load video details
      if (appr.video_id) {
        const { data } = await supabase.from('decupagem_videos').select('*').eq('id', appr.video_id).single()
        setVideo(data as { title?: string; delivery_file_url?: string } | null)
      }
      setLoading(false)
    }
    load()
  }, [token])

  async function handleApprove() {
    if (!approval || submitting) return
    setSubmitting(true)
    const ok = await approveVideo(token)
    if (ok && approval.video_id) {
      await supabase.from('decupagem_videos').update({ status: 'aprovado' }).eq('id', approval.video_id)
      await createInternalNotification(
        'video_aprovado',
        'Vídeo aprovado pelo cliente',
        `${video?.title ?? 'Vídeo'} foi aprovado por ${approval.client_name ?? 'cliente'}.`,
        approval.video_id,
      )
    }
    setStatus('approved')
    setSubmitting(false)
  }

  async function handleRequestAlteracao() {
    if (!approval || feedback.trim().length < 10 || submitting) return
    setSubmitting(true)
    const ok = await requestAlteracao(token, feedback.trim())
    if (ok && approval.video_id) {
      await supabase.from('decupagem_videos').update({ status: 'editando' }).eq('id', approval.video_id)
      await createInternalNotification(
        'alteracao_solicitada',
        'Alteração solicitada pelo cliente',
        `${video?.title ?? 'Vídeo'}: "${feedback.trim().slice(0, 100)}"`,
        approval.video_id,
      )
    }
    setStatus('requested')
    setSubmitting(false)
  }

  const alteracoesRestantes = approval ? approval.alteracoes_max - approval.alteracoes_usadas : 2

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-white/20 border-t-white/80 rounded-full animate-spin" />
      </div>
    )
  }

  if (status === 'invalid') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="text-4xl">🔗</div>
          <h2 className="text-white text-lg font-bold">Link inválido</h2>
          <p className="text-white/50 text-sm">Este link de aprovação não existe ou é inválido.</p>
        </div>
      </div>
    )
  }

  if (status === 'expired') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="text-4xl">⏰</div>
          <h2 className="text-white text-lg font-bold">Link expirado</h2>
          <p className="text-white/50 text-sm">Este link de aprovação expirou. Solicite um novo ao seu gerente.</p>
        </div>
      </div>
    )
  }

  if (status === 'approved') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="text-center space-y-4">
          <div className="text-6xl">🎉</div>
          <h2 className="text-white text-2xl font-bold">Vídeo aprovado!</h2>
          <p className="text-white/60 text-sm">Obrigado pela aprovação. Vamos programar o conteúdo!</p>
        </div>
      </div>
    )
  }

  if (status === 'requested') {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center p-6">
        <div className="text-center space-y-4">
          <div className="text-5xl">📩</div>
          <h2 className="text-white text-xl font-bold">Feedback recebido!</h2>
          <p className="text-white/60 text-sm">Nossa equipe já foi notificada e fará as alterações em breve.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-950 flex flex-col">
      {/* Header */}
      <div className="px-6 py-5 border-b border-white/10">
        <div className="max-w-lg mx-auto flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center text-sm font-bold text-white">P</div>
          <span className="text-white/60 text-sm">PROlab</span>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-lg space-y-8">
          {/* Video title */}
          <div className="text-center space-y-2">
            <p className="text-white/40 text-xs uppercase tracking-widest">Aprovação de conteúdo</p>
            <h1 className="text-white text-2xl font-bold">{video?.title ?? 'Vídeo'}</h1>
            {approval?.client_name && (
              <p className="text-white/60 text-sm">{approval.client_name}</p>
            )}
          </div>

          {/* Video player placeholder */}
          {video?.delivery_file_url ? (
            <video
              src={video.delivery_file_url}
              controls
              className="w-full rounded-2xl border border-white/10"
              style={{ maxHeight: 360 }}
            />
          ) : (
            <div className="w-full h-48 rounded-2xl border border-white/10 bg-white/5 flex items-center justify-center">
              <div className="text-center space-y-2">
                <div className="text-3xl">🎬</div>
                <p className="text-white/40 text-sm">Vídeo em finalização</p>
              </div>
            </div>
          )}

          {/* Feedback textarea */}
          {showFeedback && (
            <div className="space-y-3">
              <textarea
                value={feedback}
                onChange={e => setFeedback(e.target.value)}
                placeholder="Descreva o que precisa ser alterado (mínimo 10 caracteres)..."
                rows={4}
                className="w-full bg-white/5 border border-white/20 rounded-2xl px-4 py-3 text-white text-sm resize-none focus:outline-none focus:ring-1 focus:ring-white/30 placeholder:text-white/30"
              />
              <button
                onClick={handleRequestAlteracao}
                disabled={feedback.trim().length < 10 || submitting}
                style={{ minHeight: 56 }}
                className="w-full rounded-2xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold text-base transition-colors"
              >
                {submitting ? 'Enviando...' : 'Enviar solicitação'}
              </button>
            </div>
          )}

          {/* Action buttons */}
          {!showFeedback && (
            <div className="space-y-3">
              <button
                onClick={handleApprove}
                disabled={submitting}
                style={{ minHeight: 64 }}
                className="w-full rounded-2xl bg-green-500 hover:bg-green-400 disabled:opacity-40 text-white font-bold text-xl transition-colors"
              >
                ✓ Aprovar vídeo
              </button>

              <button
                onClick={() => setShowFeedback(true)}
                style={{ minHeight: 64 }}
                className="w-full rounded-2xl border-2 border-red-500/50 text-red-400 hover:bg-red-500/10 font-semibold text-base transition-colors"
              >
                ✕ Solicitar alteração
              </button>

              <div className="text-center space-y-1">
                <p className="text-white/30 text-xs">
                  Você tem direito a <span className="font-semibold text-white/50">{alteracoesRestantes}</span> alteração{alteracoesRestantes !== 1 ? 'ões' : ''} {approval && approval.alteracoes_usadas > 0 ? `(${approval.alteracoes_usadas} já usada${approval.alteracoes_usadas !== 1 ? 's' : ''})` : ''}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
