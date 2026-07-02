
import { createClient } from '@/utils/supabase/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import ChatBox from './components/ChatBox'

function getInitials(name: string) {
    if (!name) return 'U'
    return name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
}

export default async function InboxPage({
    searchParams,
}: {
    searchParams: Promise<{ chat?: string }>
}) {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()

    if (!user) redirect('/login')

    const params = await searchParams
    const activeChatId = params.chat

    const { data: currentUserProfile } = await supabase.from('profiles').select('*').eq('id', user.id).single()

    const { data: allMessages } = await supabase
        .from('messages')
        .select(`*, sender:profiles!messages_sender_id_fkey(id, full_name, role_type), receiver:profiles!messages_receiver_id_fkey(id, full_name, role_type)`)
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
        .order('created_at', { ascending: false })

    const partnersMap = new Map()
    allMessages?.forEach((msg) => {
        const partner = msg.sender_id === user.id ? msg.receiver : msg.sender
        if (!partnersMap.has(partner.id)) {
            partnersMap.set(partner.id, partner)
        }
    })
    const recentPartners = Array.from(partnersMap.values())

    let activePartner = null
    let activeMessages: any[] = []

    if (activeChatId) {
        const { data: partnerData } = await supabase.from('profiles').select('*').eq('id', activeChatId).single()
        activePartner = partnerData
        activeMessages = allMessages?.filter(m =>
            (m.sender_id === user.id && m.receiver_id === activeChatId) ||
            (m.receiver_id === user.id && m.sender_id === activeChatId)
        ).reverse() || []
    }

    return (
        <div className="min-h-screen pt-8 pb-12 px-4 text-slate-900 font-sans">
            <div className="max-w-6xl mx-auto">
                <h1 className="text-2xl font-bold tracking-tight mb-6">Messages</h1>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Sidebar */}
                    <div className="md:col-span-1 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden h-[600px] flex flex-col">
                        <h2 className="bg-slate-50 border-b border-slate-200 text-slate-700 font-semibold tracking-wide p-4 text-xs uppercase">Recent Conversations</h2>
                        <div className="flex-1 overflow-y-auto">
                            {recentPartners.length === 0 ? (
                                <p className="p-6 text-center text-slate-500 font-medium text-sm">No messages yet.</p>
                            ) : (
                                recentPartners.map((p: any) => (
                                    <Link href={`/inbox?chat=${p.id}`} key={p.id}>
                                        <div className={`p-4 border-b border-slate-100 hover:bg-slate-50 transition-colors flex items-center gap-3 ${activeChatId === p.id ? 'bg-blue-50/50' : ''}`}>
                                            <div className="w-10 h-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-xs font-bold border border-slate-200">
                                                {getInitials(p.full_name)}
                                            </div>
                                            <div>
                                                <p className="font-semibold text-sm text-slate-900 truncate">{p.full_name}</p>
                                                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{p.role_type}</p>
                                            </div>
                                        </div>
                                    </Link>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Chat Area */}
                    <div className="md:col-span-2">
                        {activePartner ? (
                            <ChatBox currentUser={currentUserProfile} chatPartner={activePartner} initialMessages={activeMessages} />
                        ) : (
                            <div className="h-[600px] bg-white rounded-xl border border-slate-200 shadow-sm flex items-center justify-center">
                                <p className="text-slate-400 font-medium">Select a conversation to begin.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}