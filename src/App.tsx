import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";
import EmojiPicker, { Theme } from "emoji-picker-react";
import "./App.css";

type Profile = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  created_at: string;
};

type ChannelGroup = {
  category: string;
  channels: string[];
};

type Message = {
  id: string;
  userId: string;
  name: string;
  color: string;
  time: string;
  text: string;
  edited?: boolean;
  replyTo?: {
    id: string;
    name: string;
    text: string;
  };
  reactions?: Record<string, string[]>;
};

type DbChannel = {
  id: string;
  name: string;
  category: string;
};

type DbMessage = {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
  reply_to_id: string | null;
};

type DbDMMessage = {
  id: string;
  conversation_id: string;
  user_id: string;
  content: string;
  created_at: string;
  edited_at: string | null;
  reply_to_id: string | null;
};

type DbReaction = {
  message_id: string;
  user_id: string;
  emoji: string;
};

const startingGroups: ChannelGroup[] = [
  { category: "WELCOME", channels: ["welcome", "announcements", "rules"] },
  { category: "GENERAL", channels: ["general", "random", "media"] },
  { category: "VOICE", channels: ["Lounge", "Gaming"] },
];

type Member = {
  id: string;
  name: string;
  color: string;
  status: "online" | "offline";
};

function App() {
    // Authentication
    const [session, setSession] = useState<Session | null>(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [dbChannels, setDbChannels] = useState<DbChannel[]>([]);
    const [profileLoading, setProfileLoading] = useState(false);
    const [profileError, setProfileError] = useState("");
    const [members, setMembers] = useState<Member[]>([]);
    const [membersLoading, setMembersLoading] = useState(false);
    const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
    const [channel, setChannel] = useState("general");
    const [authMode, setAuthMode] = useState<"login" | "register">("login");
    const [authEmail, setAuthEmail] = useState("");
    const [authPassword, setAuthPassword] = useState("");
    const [authDisplayName, setAuthDisplayName] = useState("");

    const [authError, setAuthError] = useState("");
    const [authMessage, setAuthMessage] = useState("");
    const [authSubmitting, setAuthSubmitting] = useState(false);

    useEffect(() => {
      supabase.auth.getSession().then(({ data, error }) => {
        if (error) {
          setAuthError(error.message);
        }

        setSession(data.session);
        setAuthLoading(false);
      });

      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((_event, session) => {
        setSession(session);
      });

      return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
      if (!session) {
        setProfile(null);
        return;
      }

      async function loadProfile() {
        setProfileLoading(true);
        setProfileError("");

        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", session!.user.id)
          .single();

        if (error) {
          console.error("Failed to load profile:", error);
          setProfileError(error.message);
          setProfile(null);
        } else {
          setProfile(data as Profile);
        }

        setProfileLoading(false);
      }

      loadProfile();
    }, [session]);

    useEffect(() => {
      if (!session) {
        setDbChannels([]);
        return;
      }

      async function loadChannels() {
        const { data, error } = await supabase
          .from("channels")
          .select("id, name, category")
          .order("position", { ascending: true });

        if (error) {
          console.error("Load channels error:", error);
          return;
        }

        setDbChannels(data ?? []);
      }

      loadChannels();
    }, [session]);

    useEffect(() => {
      if (!session) {
        setMembers([]);
        return;
      }

      async function loadMembers() {
        setMembersLoading(true);

        const { data, error } = await supabase
          .from("profiles")
          .select("id, username, display_name");

        if (error) {
          console.error("Failed to load members:", error);
        } else {
          const colors = [
            "#e5a45b",
            "#65a8dc",
            "#b18be0",
            "#65bd91",
            "#d87979",
            "#d6b45c",
          ];

          setMembers(
            data.map((user, index) => ({
              id: user.id,
              name: user.display_name || user.username,
              color: colors[index % colors.length],
              status: onlineUserIds.includes(user.id)
                ? "online"
                : "offline",
            }))
          );
        }

        setMembersLoading(false);
      }

      // 首次读取成员
      loadMembers();

      // 监听 Profiles 数据库变化
      const membersChannel = supabase
        .channel("members-realtime")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "profiles",
          },
          () => {
            console.log("Profiles changed. Reloading members...");
            loadMembers();
          }
        )
        .subscribe((status) => {
          console.log("Members Realtime:", status);
        });

      return () => {
        supabase.removeChannel(membersChannel);
      };
    }, [session]);

    useEffect(() => {
      if (!session) {
        setOnlineUserIds([]);
        return;
      }

      const presenceChannel = supabase.channel("gather-presence", {
        config: {
          presence: {
            key: session.user.id,
          },
        },
      });

      presenceChannel
        .on("presence", { event: "sync" }, () => {
          const state = presenceChannel.presenceState();

          const onlineIds = Object.keys(state);

          setOnlineUserIds(onlineIds);

          console.log("Online user IDs:", onlineIds);
                  })
        .subscribe(async (status) => {
          console.log("Presence status:", status);

          if (status === "SUBSCRIBED") {
            await presenceChannel.track({
              user_id: session.user.id,
              online_at: new Date().toISOString(),
            });

            console.log("Presence tracking started");
          }
        });

      return () => {
        supabase.removeChannel(presenceChannel);
      };
    }, [session]);

    useEffect(() => {
      setMembers((currentMembers) =>
        currentMembers.map((member) => ({
          ...member,
          status: onlineUserIds.includes(member.id)
            ? "online"
            : "offline",
        }))
      );
    }, [onlineUserIds]);
    
    useEffect(() => {
      if (!session) return;

      const selectedChannel = dbChannels.find(
        (item) => item.name === channel
      );

      if (!selectedChannel) return;

      const channelId = selectedChannel.id;

      let active = true;

      async function loadMessages() {
        const { data, error } = await supabase
          .from("messages")
          .select("id, channel_id, user_id, content, created_at, edited_at, reply_to_id")
          .eq("channel_id", channelId)
          .order("created_at", { ascending: true });

        if (error) {
          console.error("Load messages error:", error);
          return;
        }

        if (!active) return;

        const rows: DbMessage[] = (data ?? []) as DbMessage[];

        const { data: reactionRows, error: reactionError } = await supabase
        
          .from("message_reactions")
          .select("message_id, user_id, emoji")
          .in(
            "message_id",
            rows.map((item) => item.id)
          );

        if (reactionError) {
          console.error("Load reactions error:", reactionError);
        }

        const reactionMap: Record<string, Record<string, string[]>> = {};

        ((reactionRows ?? []) as DbReaction[]).forEach((reaction) => {
          if (!reactionMap[reaction.message_id]) {
            reactionMap[reaction.message_id] = {};
          }

          if (!reactionMap[reaction.message_id][reaction.emoji]) {
            reactionMap[reaction.message_id][reaction.emoji] = [];
          }

          reactionMap[reaction.message_id][reaction.emoji].push(
            reaction.user_id
          );
        });

        const userIds = [...new Set(rows.map((item) => item.user_id))];

        let profiles: Profile[] = [];

        if (userIds.length > 0) {
          const { data: profileData, error: profileError } = await supabase
            .from("profiles")
            .select("*")
            .in("id", userIds);

          if (profileError) {
            console.error("Load message profiles error:", profileError);
          } else {
            profiles = profileData ?? [];
          }
        }

        if (!active) return;

        const replyIds = [
          ...new Set(
            rows
              .map((item) => item.reply_to_id)
              .filter((id): id is string => !!id)
          ),
        ];

        const repliedMessages = rows.filter((item) =>
          replyIds.includes(item.id)
        );
        
        const mappedMessages: Message[] = rows.map((item) => {
          const sender = profiles.find(
            (person) => person.id === item.user_id
          );

          const originalMessage = repliedMessages.find(
            (reply) => reply.id === item.reply_to_id
          );

          const originalSender = originalMessage
            ? profiles.find(
                (person) => person.id === originalMessage.user_id
              )
            : undefined;

          return {
            id: item.id,
            userId: item.user_id,
            name:
              sender?.display_name ||
              sender?.username ||
              "Unknown User",
            color:
              item.user_id === session!.user.id
                ? "#65bd91"
                : "#65a8dc",
            time: new Date(item.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            text: item.content,
            edited: !!item.edited_at,
            reactions: reactionMap[item.id] ?? {},
            replyTo: originalMessage
              ? {
                  id: originalMessage.id,
                  name:
                    originalSender?.display_name ||
                    originalSender?.username ||
                    "Unknown User",
                  text: originalMessage.content,
                }
              : undefined,
          };
        });

        setChannelMessages((previous) => ({
          ...previous,
          [channel]: mappedMessages,
        }));
      }

      loadMessages();

      const messagesSubscription = supabase
        .channel(`messages-${channelId}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "messages",
            filter: `channel_id=eq.${channelId}`,
          },
          () => {
            loadMessages();
          }
        )

        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "message_reactions",
          },
          () => {
            loadMessages();
          }
        )

        .subscribe((status) => {
          console.log("Messages Realtime:", status);
        });

      return () => {
        active = false;
        supabase.removeChannel(messagesSubscription);
      };
    }, [session, channel, dbChannels]);

    async function handleAuth(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();

      setAuthError("");
      setAuthMessage("");
      setAuthSubmitting(true);

      try {
        if (authMode === "register") {
          if (!authDisplayName.trim()) {
            setAuthError("Please enter a display name.");
            return;
          }

          const { data, error } = await supabase.auth.signUp({
            email: authEmail.trim(),
            password: authPassword,
            options: {
              emailRedirectTo: window.location.origin,
              data: {
                display_name: authDisplayName.trim(),
              },
            },
          });

          if (error) throw error;

          if (!data.session) {
            setAuthMessage(
              "Registration successful! Please check your email to confirm your account."
            );
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({
            email: authEmail.trim(),
            password: authPassword,
          });

          if (error) throw error;
        }
      } catch (error) {
        setAuthError(
          error instanceof Error ? error.message : "Something went wrong."
        );
      } finally {
        setAuthSubmitting(false);
      }
    }
  const [groups, setGroups] = useState(startingGroups);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<"channels" | "dm">("channels");

  // DM 使用用户 ID，而不是显示名称
  const [activeDM, setActiveDM] = useState<string | null>(null);
  const [dmList, setDmList] = useState<string[]>([]);
  const [dmMessages, setDmMessages] = useState<Record<string, Message[]>>({});

  // 对方用户 ID -> Supabase conversation ID
  const [dmConversations, setDmConversations] = useState<
    Record<string, string>
  >({});

  const [message, setMessage] = useState("");

  const [replyTarget, setReplyTarget] = useState<{
    contextKey: string;
    message: Message;
  } | null>(null);

  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [openEmojiFor, setOpenEmojiFor] = useState<string | null>(null);

  const contextKey =
    view === "dm" ? `dm:${activeDM ?? ""}` : `channel:${channel}`;

  const [channelMessages, setChannelMessages] = useState<
    Record<string, Message[]>
  >({});

  const selectedMember = members.find(
    (member) => member.id === activeDM
  );

  useEffect(() => {
    if (!session || view !== "dm" || !activeDM) return;

    const targetUserId = activeDM;

    let active = true;
    let messagesSubscription: ReturnType<typeof supabase.channel> | null = null;

    async function loadDM() {
      const currentUserId = session!.user.id;

      const { data: tokenData } = await supabase.auth.getSession();

      if (tokenData.session) {
        const payload = JSON.parse(
          atob(tokenData.session.access_token.split(".")[1])
        );

        console.log("JWT ROLE CHECK:", {
          role: payload.role,
          sub: payload.sub,
          currentUserId,
        });
      }
      
      const { data: authData, error: authError } =
        await supabase.auth.getSession();

      console.log("DM AUTH CHECK:", {
        hasSession: !!authData.session,
        userId: authData.session?.user.id,
        sessionUserId: currentUserId,
        authError,
      });

      try {
        // 1. 查找当前用户参与的所有 DM 会话
        const { data: myParticipations, error: myError } = await supabase
          .from("dm_participants")
          .select("conversation_id")
          .eq("user_id", currentUserId);

        if (myError) throw myError;

        const conversationIds = (myParticipations ?? []).map(
          (item) => item.conversation_id
        );

        let conversationId: string | null = null;

        // 2. 在这些会话中查找对方是否也参与
        if (conversationIds.length > 0) {
          const { data: sharedParticipations, error: sharedError } =
            await supabase
              .from("dm_participants")
              .select("conversation_id")
              .eq("user_id", activeDM)
              .in("conversation_id", conversationIds)
              .limit(1);

          if (sharedError) throw sharedError;

          conversationId = sharedParticipations?.[0]?.conversation_id ?? null;
        }

        // 3. 如果没有共同会话，就创建一个
        if (!conversationId) {
          const { data: newConversation, error: createError } =
            await supabase
              .from("dm_conversations")
              .insert({})
              .select("id")
              .single();

          if (createError) throw createError;

          conversationId = newConversation.id;

          const { data: creatorCheck, error: creatorCheckError } =
            await supabase.rpc("is_dm_conversation_creator", {
              _conversation_id: conversationId,
            });

          console.log("DM CREATOR CHECK:", {
            conversationId,
            currentUserId,
            targetUserId,
            creatorCheck,
            creatorCheckError,
          });

          const { error: participantError } = await supabase.rpc(
            "create_dm_participants",
            {
              _conversation_id: conversationId,
              _target_user_id: targetUserId,
            }
          );

          if (participantError) {
            console.error("DM PARTICIPANT ERROR:", participantError);
            throw participantError;
          }
        }

        if (!active) return;

        setDmConversations((previous) => ({
          ...previous,
          [targetUserId]: conversationId!,
        }));

        // 4. 加载 DM 消息
        async function loadMessages() {
          const { data, error } = await supabase
            .from("dm_messages")
            .select(
              "id, conversation_id, user_id, content, created_at, edited_at, reply_to_id"
            )
            .eq("conversation_id", conversationId!)
            .order("created_at", { ascending: true });

          if (error) throw error;
          if (!active) return;

          const rows = (data ?? []) as DbDMMessage[];

          // 获取所有发送者的资料
          const userIds = [...new Set(rows.map((item) => item.user_id))];

          let profiles: Profile[] = [];

          if (userIds.length > 0) {
            const { data: profileData, error: profileError } = await supabase
              .from("profiles")
              .select("*")
              .in("id", userIds);

            if (profileError) throw profileError;

            profiles = profileData ?? [];
          }

          if (!active) return;

          // 找出被回复的消息
          const replyIds = rows
            .map((item) => item.reply_to_id)
            .filter((id): id is string => !!id);

          const mappedMessages: Message[] = rows.map((item) => {
            const sender = profiles.find(
              (person) => person.id === item.user_id
            );

            const originalMessage = rows.find(
              (reply) => reply.id === item.reply_to_id
            );

            const originalSender = originalMessage
              ? profiles.find(
                  (person) => person.id === originalMessage.user_id
                )
              : undefined;

            return {
              id: item.id,
              userId: item.user_id,
              name:
                sender?.display_name ||
                sender?.username ||
                "Unknown User",
              color:
                item.user_id === currentUserId
                  ? "#65bd91"
                  : "#65a8dc",
              time: new Date(item.created_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
              text: item.content,
              edited: !!item.edited_at,
              reactions: {},
              replyTo: originalMessage
                ? {
                    id: originalMessage.id,
                    name:
                      originalSender?.display_name ||
                      originalSender?.username ||
                      "Unknown User",
                    text: originalMessage.content,
                  }
                : undefined,
            };
          });

          setDmMessages((previous) => ({
            ...previous,
            [targetUserId]: mappedMessages,
          }));
        }

        await loadMessages();

        if (!active) return;

        // 5. 监听 DM 消息变化
        messagesSubscription = supabase
          .channel(`dm-messages-${conversationId}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "dm_messages",
              filter: `conversation_id=eq.${conversationId}`,
            },
            () => {
              loadMessages().catch((error) => {
                console.error("Reload DM messages error:", error);
              });
            }
          )
          .subscribe((status) => {
            console.log("DM Messages Realtime:", status);
          });
      } catch (error) {
        console.error("Load DM error:", error);

        const dbError = error as {
          message?: string;
          code?: string;
          details?: string;
          hint?: string;
        };

        console.log(
          "DM ERROR:",
          JSON.stringify(error, null, 2)
        );

        if (active) {
          window.alert(
            dbError.message || "Failed to load DM."
          );
        }
      }
    }

    loadDM();

    return () => {
      active = false;

      if (messagesSubscription) {
        supabase.removeChannel(messagesSubscription);
      }
    };
  }, [session, view, activeDM]);

  function openDM(userId: string) {
    setDmList((previous) =>
      previous.includes(userId) ? previous : [...previous, userId]
    );

    setActiveDM(userId);
    setView("dm");
    setMessage("");
    setReplyTarget(null);
    setEditingMessageId(null);
    setOpenEmojiFor(null);
  }

  function addChannel(category: string) {
    const name = window.prompt("Enter a channel name:");
    if (!name?.trim()) return;

    const cleanName = name.trim().toLowerCase().replace(/\s+/g, "-");
    const exists = groups.some((group) =>
      group.channels.some((item) => item.toLowerCase() === cleanName)
    );

    if (exists) {
      window.alert("A channel with that name already exists.");
      return;
    }

    setGroups((previous) =>
      previous.map((group) =>
        group.category === category
          ? { ...group, channels: [...group.channels, cleanName] }
          : group
      )
    );
    setChannel(cleanName);
    setView("channels");
    setCollapsed((previous) => ({ ...previous, [category]: false }));
  }

  function renameChannel(oldName: string, category: string) {
    const name = window.prompt("Enter the new channel name:", oldName);
    if (!name?.trim()) return;

    const newName = name.trim().toLowerCase().replace(/\s+/g, "-");
    const exists = groups.some((group) =>
      group.channels.some(
        (item) => item.toLowerCase() === newName && item !== oldName
      )
    );

    if (exists) {
      window.alert("A channel with that name already exists.");
      return;
    }

    setGroups((previous) =>
      previous.map((group) =>
        group.category === category
          ? {
              ...group,
              channels: group.channels.map((item) =>
                item === oldName ? newName : item
              ),
            }
          : group
      )
    );

    if (channel === oldName) setChannel(newName);
  }

  function deleteChannel(name: string, category: string) {
    if (!window.confirm(`Delete #${name}?`)) return;

    const updated = groups.map((group) =>
      group.category === category
        ? { ...group, channels: group.channels.filter((item) => item !== name) }
        : group
    );

    setGroups(updated);

    if (channel === name) {
      setChannel(updated.flatMap((group) => group.channels)[0] || "");
    }
  }

  async function sendMessage() {
    if (!session) return;

    const text = message.trim();
    if (!text) return;

    // DM 保存到 Supabase
    if (view === "dm") {
      if (!activeDM) return;

      const conversationId = dmConversations[activeDM];

      if (!conversationId) {
        window.alert("DM conversation is not ready yet. Please try again.");
        return;
      }

      const validReply =
        replyTarget?.contextKey === contextKey
          ? replyTarget.message
          : null;

      const { error } = await supabase
        .from("dm_messages")
        .insert({
          conversation_id: conversationId,
          user_id: session.user.id,
          content: text,
          reply_to_id: validReply?.id || null,
        });

      if (error) {
        console.error("Send DM message error:", error);
        window.alert(error.message);
        return;
      }

      setMessage("");
      setReplyTarget(null);
      return;
    }

    // 找到当前频道在 Supabase 中的 ID
    const selectedChannel = dbChannels.find(
      (item) => item.name === channel
    );

    if (!selectedChannel) {
      window.alert("Channel not found in database.");
      return;
    }

    const validReply =
      replyTarget?.contextKey === contextKey
        ? replyTarget.message
        : null;

    const { error } = await supabase.from("messages").insert({
      channel_id: selectedChannel.id,
      user_id: session.user.id,
      content: text,
      reply_to_id: validReply?.id || null,
    });

    if (error) {
      console.error("Send message error:", error);
      window.alert(error.message);
      return;
    }

    setMessage("");
    setReplyTarget(null);
  }

  function updateCurrentMessages(
    updater: (previous: Message[]) => Message[]
  ) {
    if (view === "dm" && activeDM) {
      setDmMessages((previous) => ({
        ...previous,
        [activeDM]: updater(previous[activeDM] || []),
      }));
    } else if (view === "channels") {
      setChannelMessages((previous) => ({
        ...previous,
        [channel]: updater(previous[channel] || []),
      }));
    }
  }

  function startReply(item: Message) {
    setReplyTarget({ contextKey, message: item });
    setEditingMessageId(null);
    setEditingText("");
    setOpenEmojiFor(null);
  }

  function startEdit(item: Message) {
    if (item.userId !== session?.user.id) return;

    setEditingMessageId(item.id);
    setEditingText(item.text);
    setReplyTarget(null);
    setOpenEmojiFor(null);
  }

  function cancelEdit() {
    setEditingMessageId(null);
    setEditingText("");
  }

  async function saveEdit(id: string) {
    const text = editingText.trim();
    if (!text || !session) return;

    // DM 暂时使用本地编辑
    if (view === "dm") {
      updateCurrentMessages((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, text, edited: true } : item
        )
      );

      cancelEdit();
      return;
    }

    // 频道消息更新到 Supabase
    const { error } = await supabase
      .from("messages")
      .update({
        content: text,
        edited_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("user_id", session.user.id)
      .select("id")
      .single();

    if (error) {
      console.error("Edit message error:", error);
      window.alert(error.message);
      return;
    }

    cancelEdit();
  }

  async function deleteMessage(id: string) {
    if (!window.confirm("Delete this message?")) return;
    if (!session) return;

    // DM 暂时使用本地删除
    if (view === "dm") {
      updateCurrentMessages((previous) =>
        previous.filter((item) => item.id !== id)
      );

      if (editingMessageId === id) cancelEdit();
      setOpenEmojiFor(null);
      return;
    }

    // 频道消息从 Supabase 删除
    const { error } = await supabase
      .from("messages")
      .delete()
      .eq("id", id)
      .eq("user_id", session.user.id)
      .select("id")
      .single();

    if (error) {
      console.error("Delete message error:", error);
      window.alert(error.message);
      return;
    }

    if (editingMessageId === id) cancelEdit();
    setOpenEmojiFor(null);
  }

  async function toggleReaction(id: string, emoji: string) {
    if (!session) return;

    // DM 暂时保留本地反应
    if (view === "dm") {
      updateCurrentMessages((previous) =>
        previous.map((item) => {
          if (item.id !== id) return item;

          const reactions = { ...item.reactions };
          const users = reactions[emoji] || [];
          const myId = session.user.id;

          reactions[emoji] = users.includes(myId)
            ? users.filter((user) => user !== myId)
            : [...users, myId];

          if (reactions[emoji].length === 0) {
            delete reactions[emoji];
          }

          return { ...item, reactions };
        })
      );

      return;
    }

    // Check whether this user already reacted
    const { data: existing, error: findError } = await supabase
      .from("message_reactions")
      .select("message_id")
      .eq("message_id", id)
      .eq("user_id", session.user.id)
      .eq("emoji", emoji)
      .maybeSingle();

    if (findError) {
      console.error("Find reaction error:", findError);
      window.alert(findError.message);
      return;
    }

    if (existing) {
      // Remove existing reaction
      const { error } = await supabase
        .from("message_reactions")
        .delete()
        .eq("message_id", id)
        .eq("user_id", session.user.id)
        .eq("emoji", emoji);

      if (error) {
        console.error("Remove reaction error:", error);
        window.alert(error.message);
      }
    } else {
      // Add new reaction
      const { error } = await supabase
        .from("message_reactions")
        .insert({
          message_id: id,
          user_id: session.user.id,
          emoji,
        });

      if (error) {
        console.error("Add reaction error:", error);
        window.alert(error.message);
      }
    }
  }

  const currentMessages = view === "dm"
    ? (activeDM ? dmMessages[activeDM] || [] : [])
    : (channelMessages[channel] || []);

  if (authLoading) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">G</div>
          <h2>Gather</h2>
          <p>Loading your account...</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-logo">G</div>

          <h1>Gather</h1>

          <p className="auth-subtitle">
            Your community, all in one place.
          </p>

          <div className="auth-tabs">
            <button
              className={authMode === "login" ? "active" : ""}
              onClick={() => {
                setAuthMode("login");
                setAuthError("");
                setAuthMessage("");
              }}
            >
              Login
            </button>

            <button
              className={authMode === "register" ? "active" : ""}
              onClick={() => {
                setAuthMode("register");
                setAuthError("");
                setAuthMessage("");
              }}
            >
              Register
            </button>
          </div>

          <form className="auth-form" onSubmit={handleAuth}>
            {authMode === "register" && (
              <label>
                Display Name
                <input
                  value={authDisplayName}
                  onChange={(event) =>
                    setAuthDisplayName(event.target.value)
                  }
                  placeholder="Your name"
                  required
                />
              </label>
            )}

            <label>
              Email
              <input
                type="email"
                value={authEmail}
                onChange={(event) => setAuthEmail(event.target.value)}
                placeholder="you@example.com"
                required
              />
            </label>

            <label>
              Password
              <input
                type="password"
                value={authPassword}
                onChange={(event) => setAuthPassword(event.target.value)}
                placeholder="Enter your password"
                minLength={6}
                required
              />
            </label>

            {authError && (
              <div className="auth-error">{authError}</div>
            )}

            {authMessage && (
              <div className="auth-message">{authMessage}</div>
            )}

            <button
              type="submit"
              className="auth-submit"
              disabled={authSubmitting}
            >
              {authSubmitting
                ? "Please wait..."
                : authMode === "login"
                  ? "Login"
                  : "Create Account"}
            </button>
          </form>

          <p className="auth-footer">
            {authMode === "login"
              ? "New to Gather? Create an account."
              : "Already have an account? Login instead."}
          </p>
        </div>
      </div>
    );
  }
    
  return (
    <div className="app">
      <aside className="server-bar">
        <div className="brand-logo">G</div>
        <div className="server-divider" />

        <button
          className={`server-icon ${view === "channels" ? "active" : ""}`}
          title="Community"
          onClick={() => setView("channels")}
        >
          G
        </button>

        <button
          className={`server-icon ${view === "dm" ? "active" : ""}`}
          title="Direct Messages"
          onClick={() => {
            setView("dm");
            if (!activeDM && dmList.length > 0) setActiveDM(dmList[0]);
          }}
        >
          ✉
        </button>
      </aside>

      <aside className="channel-sidebar">
        <div className="community-header">
          <span>{view === "dm" ? "Direct Messages" : "Gather Community"}</span>
          <span className="header-arrow">⌄</span>
        </div>

        <div className="channel-scroll">
          {view === "channels" ? (
            groups.map((group) => (
              <div className="channel-group" key={group.category}>
                <div className="category-heading">
                  <button
                    className="category-toggle"
                    onClick={() =>
                      setCollapsed((previous) => ({
                        ...previous,
                        [group.category]: !previous[group.category],
                      }))
                    }
                  >
                    <span className="category-chevron">
                      {collapsed[group.category] ? "›" : "⌄"}
                    </span>
                    {group.category}
                  </button>

                  <button
                    className="add-channel"
                    title="Add channel"
                    onClick={() => addChannel(group.category)}
                  >
                    +
                  </button>
                </div>

                {!collapsed[group.category] &&
                  group.channels.map((item) => (
                    <div className="channel-row" key={item}>
                      <button
                        className={`channel-button ${channel === item ? "selected" : ""}`}
                        onClick={() => {
                          setChannel(item);
                          setView("channels");
                          setReplyTarget(null);
                          setEditingMessageId(null);
                          setOpenEmojiFor(null);
                        }}
                      >
                        <span className="channel-hash">
                          {group.category === "VOICE" ? "◖" : "#"}
                        </span>
                        <span className="channel-name">{item}</span>
                      </button>

                      <div className="channel-actions">
                        <button onClick={() => renameChannel(item, group.category)} title="Rename">✎</button>
                        <button onClick={() => deleteChannel(item, group.category)} title="Delete">×</button>
                      </div>
                    </div>
                  ))}
              </div>
            ))
          ) : (
            <>
              <div className="dm-section-title">DIRECT MESSAGES</div>
              {dmList.length === 0 && (
                <p className="dm-empty-hint">
                  No conversations yet. Click a member on the right to start a DM.
                </p>
              )}
              {dmList.map((userId) => {
                const person = members.find((member) => member.id === userId);
                if (!person) return null;
                return (
                  <button
                    className={`dm-list-item ${activeDM === userId ? "selected" : ""}`}
                    key={userId}
                    onClick={() => {
                      setActiveDM(userId);
                      setReplyTarget(null);
                      setEditingMessageId(null);
                      setOpenEmojiFor(null);
                    }}
                  >
                    <span
                      className="avatar dm-small-avatar"
                      style={{ background: person?.color || "#777" }}
                    >
                      {person.name[0]}
                    </span>
                    <span>{person.name}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="user-panel">
          <div className="avatar you-avatar">Y</div>
          <div className="user-info">
            <strong>
              {profileLoading
                ? "Loading..."
                : profile?.display_name ||
                  session.user.email?.split("@")[0] ||
                  "User"}
            </strong>
            <span>Online</span>
          </div>
          <button
            className="user-action"
            title="Log out"
            onClick={async () => {
              const { error } = await supabase.auth.signOut();

              if (error) {
                window.alert(error.message);
              }
            }}
          >
            ↪
          </button>
          <button className="user-action" title="Settings">⚙</button>
          <button className="user-action" title="Mute">🎙</button>
        </div>
      </aside>

      <main className="chat-area">
        <header className="chat-header">
          {view === "dm" && selectedMember ? (
            <>
              <div
                className="avatar dm-header-avatar"
                style={{ background: selectedMember.color }}
              >
                {selectedMember.name[0]}
              </div>
              <strong>{selectedMember.name}</strong>
              <div className="header-separator" />
              <span className="channel-description">Direct Message</span>
            </>
          ) : (
            <>
              <span className="header-hash">{view === "dm" ? "✉" : "#"}</span>
              <strong>
                {view === "dm" ? "Direct Messages" : channel || "No channel selected"}
              </strong>
              <div className="header-separator" />
              <span className="channel-description">
                {view === "dm" ? "Your private conversations" : `Welcome to #${channel}`}
              </span>
            </>
          )}

          <div className="header-tools">
            <button title="Notifications">🔔</button>
            <button title="Pinned messages">📌</button>
            <button title="Search">⌕</button>
          </div>
        </header>


        <section className="messages">
          {view === "dm" && !activeDM ? (
            <div className="empty-channel">
              <h2>Your messages</h2>
              <p>Select a conversation or click a member to start a new one.</p>
            </div>
          ) : (
            <>
              <div className="welcome-message">
                <div className="welcome-icon">
                  {view === "dm" ? "✉" : "#"}
                </div>
                <h1>
                  {view === "dm"
                    ? `This is the beginning of your conversation with ${
                        selectedMember?.name || "this user"
                      }.`
                    : `Welcome to #${channel}!`}
                </h1>
                <p>
                  {view === "dm"
                    ? "Only you and this person can see this conversation."
                    : "This is the beginning of this channel."}
                </p>
              </div>

              {currentMessages.map((item) => (
                <div className="message message-row" key={item.id}>
                  <div
                    className="avatar message-avatar"
                    style={{ background: item.color }}
                  >
                    {item.name[0]}
                  </div>

                  <div className="message-content">
                    <div className="message-meta">
                      <strong>{item.name}</strong>
                      <span>
                        {item.time}
                        {item.edited && " (edited)"}
                      </span>
                    </div>

                    {editingMessageId === item.id ? (
                      <div className="inline-edit">
                        <textarea
                          autoFocus
                          value={editingText}
                          onChange={(event) => setEditingText(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" && !event.shiftKey) {
                              event.preventDefault();
                              saveEdit(item.id);
                            }

                            if (event.key === "Escape") {
                              cancelEdit();
                            }
                          }}
                        />

                        <div className="inline-edit-actions">
                          <span>ESC to cancel · ENTER to save</span>
                          <button type="button" onClick={cancelEdit}>
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEdit(item.id)}
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {item.replyTo && (
                          <div className="reply-reference">
                            ↳ {item.replyTo.name}: {item.replyTo.text}
                          </div>
                        )}

                        <p>{item.text}</p>

                        <div className="reaction-list">
                          {Object.entries(item.reactions || {}).map(
                            ([emoji, users]) => (
                              <button
                                className="reaction-chip"
                                key={emoji}
                                onClick={() => toggleReaction(item.id, emoji)}
                              >
                                {emoji} {users.length}
                              </button>
                            )
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  {editingMessageId !== item.id && (
                    <div className="message-toolbar">
                      <button
                        type="button"
                        title="Add reaction"
                        onClick={() =>
                          setOpenEmojiFor(
                            openEmojiFor === item.id ? null : item.id
                          )
                        }
                      >
                        😀
                      </button>

                      <button
                        type="button"
                        title="Reply"
                        onClick={() => startReply(item)}
                      >
                        ↩
                      </button>

                      {item.userId === session?.user.id && (
                        <>
                          <button
                            type="button"
                            title="Edit"
                            onClick={() => startEdit(item)}
                          >
                            ✎
                          </button>

                          <button
                            type="button"
                            title="Delete"
                            onClick={() => deleteMessage(item.id)}
                          >
                            🗑
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {openEmojiFor === item.id && (
                    <div className="emoji-picker-popover">
                      <button
                        type="button"
                        className="emoji-picker-close"
                        onClick={() => setOpenEmojiFor(null)}
                      >
                        ×
                      </button>

                      <EmojiPicker
                        theme={Theme.DARK}
                        width={320}
                        height={400}
                        onEmojiClick={(emojiData) => {
                          toggleReaction(item.id, emojiData.emoji);
                          setOpenEmojiFor(null);
                        }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </>
          )}
        </section>

        <div className="composer-area">
          {replyTarget?.contextKey === contextKey && (
            <div className="replying-banner">
              <div className="replying-banner-content">
                <strong>
                  Replying to @{replyTarget.message.name}
                </strong>
                <span>{replyTarget.message.text}</span>
              </div>

              <button
                type="button"
                title="Cancel reply"
                onClick={() => setReplyTarget(null)}
              >
                ×
              </button>
            </div>
          )}

          <form
            className="message-input-area"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <button type="button" className="add-button">＋</button>

            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={
                view === "dm"
                  ? activeDM
                    ? `Message @${selectedMember?.name || "User"}`
                    : "Select a conversation"
                  : channel ? `Message #${channel}` : "Select a channel first"
              }
              disabled={view === "dm" ? !activeDM : !channel}
            />

            <button
              type="submit"
              className="send-button"
              disabled={view === "dm" ? !activeDM : !channel}
            >
              ➤
            </button>
          </form>
        </div>
      </main>

      <aside className="member-sidebar">
        <div className="member-heading">
          MEMBERS — {members.filter((member) => member.status !== "offline").length}
        </div>

        {members.map((member) => (
          <button
            className="member"
            key={member.name}
            onClick={() => openDM(member.id)}
            title={`Message ${member.name}`}
          >
            <div
              className="avatar member-avatar"
              style={{ background: member.color }}
            >
              {member.name[0]}
              <span className={`status-dot ${member.status}`} />
            </div>
            <span>{member.name}</span>
          </button>
        ))}
      </aside>
    </div>
  );
}

export default App;
