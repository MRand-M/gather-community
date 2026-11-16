import { useState } from "react";
import "./App.css";

type ChannelGroup = {
  category: string;
  channels: string[];
};

type Message = {
  id: number;
  name: string;
  color: string;
  time: string;
  text: string;
};

const startingGroups: ChannelGroup[] = [
  { category: "WELCOME", channels: ["welcome", "announcements", "rules"] },
  { category: "GENERAL", channels: ["general", "random", "media"] },
  { category: "VOICE", channels: ["Lounge", "Gaming"] },
];

const members = [
  { name: "Alex", color: "#e5a45b", status: "online" },
  { name: "Sam", color: "#65a8dc", status: "online" },
  { name: "Jordan", color: "#b18be0", status: "online" },
  { name: "Taylor", color: "#65bd91", status: "idle" },
  { name: "Chris", color: "#d87979", status: "offline" },
];

const initialMessages: Message[] = [
  { id: 1, name: "Alex", color: "#e5a45b", time: "09:30", text: "Welcome to Gather! 🎉" },
  { id: 2, name: "Sam", color: "#65a8dc", time: "09:32", text: "Hey everyone!" },
  { id: 3, name: "Jordan", color: "#b18be0", time: "09:35", text: "This is our new community." },
];

function App() {
  const [groups, setGroups] = useState(startingGroups);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [channel, setChannel] = useState("general");

  const [view, setView] = useState<"channels" | "dm">("channels");
  const [activeDM, setActiveDM] = useState<string | null>(null);
  const [dmList, setDmList] = useState<string[]>([]);
  const [dmMessages, setDmMessages] = useState<Record<string, Message[]>>({});

  const [message, setMessage] = useState("");
  const [channelMessages, setChannelMessages] = useState<
    Record<string, Message[]>
  >({
    general: initialMessages,
    welcome: [],
    announcements: [],
    rules: [],
    random: [],
    media: [],
    Lounge: [],
    Gaming: [],
  });

  const selectedMember = members.find((member) => member.name === activeDM);

  function openDM(name: string) {
    setDmList((previous) =>
      previous.includes(name) ? previous : [...previous, name]
    );
    setActiveDM(name);
    setView("dm");
    setMessage("");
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

  function sendMessage() {
    const text = message.trim();
    if (!text) return;

    const newMessage: Message = {
      id: Date.now(),
      name: "You",
      color: "#65bd91",
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      text,
    };

    if (view === "dm" && activeDM) {
      setDmMessages((previous) => ({
        ...previous,
        [activeDM]: [...(previous[activeDM] || []), newMessage],
      }));
    } else if (view === "channels") {
        setChannelMessages((prev) => ({
          ...prev,
          [channel]: [...(prev[channel] || []), newMessage],
        }));
      }

    setMessage("");
  }

  const currentMessages = view === "dm"
    ? (activeDM ? dmMessages[activeDM] || [] : [])
    : (channelMessages[channel] || []);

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
              {dmList.map((name) => {
                const person = members.find((member) => member.name === name);
                return (
                  <button
                    className={`dm-list-item ${activeDM === name ? "selected" : ""}`}
                    key={name}
                    onClick={() => setActiveDM(name)}
                  >
                    <span
                      className="avatar dm-small-avatar"
                      style={{ background: person?.color || "#777" }}
                    >
                      {name[0]}
                    </span>
                    <span>{name}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <div className="user-panel">
          <div className="avatar you-avatar">Y</div>
          <div className="user-info">
            <strong>You</strong>
            <span>Online</span>
          </div>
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
                    ? `This is the beginning of your conversation with ${activeDM}.`
                    : `Welcome to #${channel}!`}
                </h1>
                <p>
                  {view === "dm"
                    ? "Only you and this person can see this conversation."
                    : "This is the beginning of this channel."}
                </p>
              </div>

              {currentMessages.map((item) => (
                <div className="message" key={item.id}>
                  <div
                    className="avatar message-avatar"
                    style={{ background: item.color }}
                  >
                    {item.name[0]}
                  </div>
                  <div className="message-content">
                    <div className="message-meta">
                      <strong>{item.name}</strong>
                      <span>{item.time}</span>
                    </div>
                    <p>{item.text}</p>
                  </div>
                </div>
              ))}
            </>
          )}
        </section>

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
                ? activeDM ? `Message @${activeDM}` : "Select a conversation"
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
      </main>

      <aside className="member-sidebar">
        <div className="member-heading">
          MEMBERS — {members.filter((member) => member.status !== "offline").length}
        </div>

        {members.map((member) => (
          <button
            className="member"
            key={member.name}
            onClick={() => openDM(member.name)}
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
