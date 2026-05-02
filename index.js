const {
    Client,
    GatewayIntentBits,
    SlashCommandBuilder,
    Routes,
    REST,
    PermissionsBitField,
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    ChannelType,
    ModalBuilder,
    TextInputBuilder,
    TextInputStyle
} = require("discord.js");

const fs = require("fs");
const path = require("path");

// ===== CONFIGURAÇÃO VIA VARIÁVEIS DE AMBIENTE (DISCLOUD) =====
const TOKEN = process.env.TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const OWNER_ID = process.env.OWNER_ID || "1413932891787759752";

// ID do cargo Top 1
const TOP_1_ROLE_ID = process.env.TOP_1_ROLE_ID || "1345164613561356348"; 

if (!TOKEN || !CLIENT_ID) {
    console.error("❌ ERRO: As variáveis de ambiente TOKEN e CLIENT_ID não foram configuradas!");
    process.exit(1);
}

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMembers
    ]
});

// ===== DB =====
const DB_PATH = path.join(__dirname, "db.json");
function loadDB() {
    try {
        if (!fs.existsSync(DB_PATH)) { fs.writeFileSync(DB_PATH, "{}"); return {}; }
        return JSON.parse(fs.readFileSync(DB_PATH, "utf-8") || "{}");
    } catch { return {}; }
}
let db = loadDB();
function saveDB() { try { fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); } catch {} }

function loadJSON(filename, fallback) {
    const fp = path.join(__dirname, filename);
    try {
        if (!fs.existsSync(fp)) { fs.writeFileSync(fp, JSON.stringify(fallback, null, 2)); return fallback; }
        return JSON.parse(fp.endsWith(".json") ? fs.readFileSync(fp, "utf-8") : fallback);
    } catch { return fallback; }
}
let hosts = loadJSON("hosts.json", []);
const saveHosts = () => fs.writeFileSync(path.join(__dirname, "hosts.json"), JSON.stringify(hosts, null, 2));
const isHost = (id) => hosts.includes(id);
let seasonData = loadJSON("season.json", { currentSeason: 1, history: {} });
const saveSeason = () => fs.writeFileSync(path.join(__dirname, "season.json"), JSON.stringify(seasonData, null, 2));

// ===== RANKS =====
const ranks = [
    { name: "Unranked", points: -1, mmrThreshold: 0, emote: "unranked" },
    { name: "Ferro I", points: 0, mmrThreshold: 800, emote: "ferro1" },
    { name: "Ferro II", points: 100, mmrThreshold: 850, emote: "ferro2" },
    { name: "Ferro III", points: 200, mmrThreshold: 900, emote: "ferro3" },
    { name: "Bronze I", points: 300, mmrThreshold: 1000, emote: "bronze1" },
    { name: "Bronze II", points: 400, mmrThreshold: 1050, emote: "bronze2" },
    { name: "Bronze III", points: 500, mmrThreshold: 1100, emote: "bronze3" },
    { name: "Prata I", points: 600, mmrThreshold: 1200, emote: "prata1" },
    { name: "Prata II", points: 700, mmrThreshold: 1250, emote: "prata2" },
    { name: "Prata III", points: 800, mmrThreshold: 1300, emote: "prata3" },
    { name: "Ouro I", points: 900, mmrThreshold: 1400, emote: "ouro1" },
    { name: "Ouro II", points: 1000, mmrThreshold: 1450, emote: "ouro2" },
    { name: "Ouro III", points: 1100, mmrThreshold: 1500, emote: "ouro3" },
    { name: "Platina I", points: 1200, mmrThreshold: 1600, emote: "platina1" },
    { name: "Platina II", points: 1300, mmrThreshold: 1650, emote: "platina2" },
    { name: "Platina III", points: 1400, mmrThreshold: 1700, emote: "platina3" },
    { name: "Diamante I", points: 1500, mmrThreshold: 1800, emote: "diamante1" },
    { name: "Diamante II", points: 1600, mmrThreshold: 1850, emote: "diamante2" },
    { name: "Diamante III", points: 1700, mmrThreshold: 1900, emote: "diamante3" },
    { name: "Ascendente I", points: 1800, mmrThreshold: 2000, emote: "ascendent1" },
    { name: "Ascendente II", points: 1900, mmrThreshold: 2050, emote: "ascendent2" },
    { name: "Ascendente III", points: 2000, mmrThreshold: 2100, emote: "ascendent3" },
    { name: "Imortal I", points: 2100, mmrThreshold: 2200, emote: "immortal1" },
    { name: "Imortal II", points: 2200, mmrThreshold: 2300, emote: "immortal2" },
    { name: "Imortal III", points: 2300, mmrThreshold: 2400, emote: "immortal3" },
    { name: "Radiante", points: 2500, mmrThreshold: 2600, emote: "radiante" }
];

function getRankEmote(guild, emoteName) {
    const e = guild.emojis.cache.find(x => x.name === emoteName);
    return e ? `<:${e.name}:${e.id}>` : "";
}
function getRank(points) {
    if (points === -1) return ranks[0];
    for (let i = ranks.length - 1; i >= 1; i--) {
        if (points >= ranks[i].points) return ranks[i];
    }
    return ranks[1];
}
function ensureUser(id, username) {
    if (!db[id]) {
        db[id] = { points: -1, mmr: 1000, wins: 0, losses: 0, winstreak: 0, maxWinstreak: 0, placementMatches: 0, placementWins: 0, tournamentWins: 0, username: username || null, history: [] };
        saveDB();
    } else {
        if (!db[id].history)           db[id].history = [];
        if (db[id].mmr === undefined)  db[id].mmr = 1000;
        if (db[id].maxWinstreak === undefined) db[id].maxWinstreak = 0;
        if (username) db[id].username = username;
    }
    return db[id];
}

// ===== SISTEMA TOP 1 AUTOMÁTICO =====
async function atualizarTop1(guild) {
    try {
        let role = guild.roles.cache.get(TOP_1_ROLE_ID) || guild.roles.cache.find(r => r.name.toLowerCase() === "top 1");
        if (!role) return;

        let topUserId = null;
        let maxPoints = -1;

        for (const id in db) {
            if (db[id].points > maxPoints) {
                maxPoints = db[id].points;
                topUserId = id;
            }
        }

        if (!topUserId) return;

        const currentTopMembers = role.members;
        for (const [memberId, member] of currentTopMembers) {
            if (memberId !== topUserId) await member.roles.remove(role).catch(() => {});
        }

        const newTopMember = await guild.members.fetch(topUserId).catch(() => null);
        if (newTopMember && !newTopMember.roles.cache.has(role.id)) {
            await newTopMember.roles.add(role).catch(() => {});
        }
    } catch (error) { console.error("Erro ao atualizar Top 1:", error); }
}

// ===== MMR / RR =====
function calculateMMRChange(winnerMMR, loserMMR) {
    const K = 32;
    const expW = 1 / (1 + Math.pow(10, (loserMMR - winnerMMR) / 400));
    const expL = 1 / (1 + Math.pow(10, (winnerMMR - loserMMR) / 400));
    return { mmrChangeWinner: Math.round(K * (1 - expW)), mmrChangeLoser: Math.round(K * (0 - expL)) };
}

function calculateRRChange(winnerData, loserData) {
    if (winnerData.points === -1) return { rrGain: 0, rrLoss: 0, doubleRankUp: false, instantRankUp: null };
    let rrGain = 20, rrLoss = -15, doubleRankUp = false, instantRankUp = null;
    const wRank = getRank(winnerData.points);
    const lRank = getRank(loserData ? loserData.points : 0);
    
    for (let i = ranks.length - 1; i >= 0; i--) {
        if (winnerData.mmr >= ranks[i].mmrThreshold && ranks[i].points > winnerData.points) {
            instantRankUp = ranks[i];
            break;
        }
    }

    const nextRankIndex = ranks.findIndex(r => r.name === wRank.name) + 1;
    const nextRank = ranks[nextRankIndex] || wRank;
    
    if (winnerData.mmr > nextRank.mmrThreshold + 100) {
        rrGain += 15;
        const twoAbove = ranks[nextRankIndex + 1] || nextRank;
        if (winnerData.mmr > twoAbove.mmrThreshold) doubleRankUp = true;
    } else if (winnerData.mmr > wRank.mmrThreshold + 50) rrGain += 5;
    else if (winnerData.mmr < wRank.mmrThreshold - 50) rrGain -= 5;
    
    if (loserData && loserData.points !== -1) {
        if (loserData.mmr > lRank.mmrThreshold + 50) rrLoss += 5;
        else if (loserData.mmr < lRank.mmrThreshold - 50) rrLoss -= 5;
    } else rrLoss = 0;
    
    if (winnerData.winstreak >= 2) rrGain += Math.min(10, winnerData.winstreak * 2);
    if (winnerData.winstreak >= 5) doubleRankUp = true;
    
    return { rrGain, rrLoss, doubleRankUp, instantRankUp };
}

// ===== MODOS =====
const MODOS = {
    "1v1":     { times: 2, porTime: 1, tipo: "versus" },
    "2v2":     { times: 2, porTime: 2, tipo: "versus" },
    "3v3":     { times: 2, porTime: 3, tipo: "versus" },
    "4v4":     { times: 2, porTime: 4, tipo: "versus" },
    "1v1v1":   { times: 3, porTime: 1, tipo: "ffa"    },
    "1v1v1v1": { times: 4, porTime: 1, tipo: "ffa"    },
    "2v2v2":   { times: 3, porTime: 2, tipo: "ffa"    },
    "2v2v2v2": { times: 4, porTime: 2, tipo: "ffa"    },
};
const TEAM_LABELS  = ["Time 1 🔵", "Time 2 🔴", "Time 3 🟢", "Time 4 🟡"];
const TEAM_BTN_STYLE = [ButtonStyle.Primary, ButtonStyle.Danger, ButtonStyle.Success, ButtonStyle.Secondary];

// ===== ESTADO =====
const filas    = new Map(); 
const partidas = new Map(); 
const acoesPendentes = new Map(); 

// ===== HELPERS FILA =====
function encontrarTime(fila, userId) {
    for (let i = 0; i < fila.times.length; i++) {
        if (fila.times[i].find(p => p.id === userId)) return i;
    }
    return -1;
}
function estaEmAlgumaFila(userId) {
    for (const [msgId, fila] of filas) {
        if (encontrarTime(fila, userId) !== -1) return { msgId, fila };
    }
    return null;
}
function estaEmAlgumaPartida(userId) {
    for (const [chId, p] of partidas) {
        if (p.fila.times.flat().find(pl => pl.id === userId)) return { chId, partida: p };
    }
    return null;
}

function filaCheou(fila) {
    const m = MODOS[fila.modo];
    return fila.times.every(t => t.length >= m.porTime);
}

// ===== VISUAL DE FILA =====
function buildFilaEmbed(fila) {
    const m = MODOS[fila.modo];
    const total = m.times * m.porTime;
    const inscritos = fila.times.reduce((a, t) => a + t.length, 0);
    
    let jogadoresTexto = "";
    for (let i = 0; i < m.times; i++) {
        const membros = fila.times[i].length > 0 ? fila.times[i].map(p => `• ${p.username}`).join("\n") : "Sem jogadores...";
        jogadoresTexto += `**${TEAM_LABELS[i]}**\n${membros}\n\n`;
    }

    const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle(`${fila.modo.toUpperCase()} | Fila`)
        .setDescription(
            `» Formato: \`${fila.modo} Stumbleguys\`\n` +
            `💰 Preço: \`R$ 1,00\`\n\n` +
            `👑 **Jogadores**\n` +
            jogadoresTexto.trim()
        )
        .setFooter({ text: `Status: ${inscritos}/${total} jogadores` });
    
    return embed;
}

function buildFilaButtons(fila) {
    const m = MODOS[fila.modo];
    const btns = [];
    for (let i = 0; i < m.times; i++) {
        const cheio = fila.times[i].length >= m.porTime;
        btns.push(new ButtonBuilder().setCustomId(`fe_${i}`).setLabel(`Entrar ${TEAM_LABELS[i]}`).setStyle(cheio ? ButtonStyle.Secondary : ButtonStyle.Success).setDisabled(cheio));
    }
    btns.push(new ButtonBuilder().setCustomId("fs").setLabel("Sair").setStyle(ButtonStyle.Danger));
    const rows = [];
    for (let i = 0; i < btns.length; i += 5) rows.push(new ActionRowBuilder().addComponents(btns.slice(i, i + 5)));
    return rows;
}

function buildResultadoBtns(fila) {
    const btns = fila.times.map((_, i) =>
        new ButtonBuilder().setCustomId(`rt_${i}`).setLabel(`🏆 ${TEAM_LABELS[i]} ganhou`).setStyle(TEAM_BTN_STYLE[i])
    );
    const rows = [];
    for (let i = 0; i < btns.length; i += 5) rows.push(new ActionRowBuilder().addComponents(btns.slice(i, i + 5)));
    return rows;
}

// ===== CRIAR CANAIS =====
async function criarCanaisPartida(guild, fila) {
    try {
        let cat = guild.channels.cache.find(c => c.name === "🎮 Ranked" && c.type === ChannelType.GuildCategory);
        if (!cat) cat = await guild.channels.create({ name: "🎮 Ranked", type: ChannelType.GuildCategory, permissionOverwrites: [{ id: guild.roles.everyone, deny: [PermissionsBitField.Flags.ViewChannel] }] });
        const todos = fila.times.flat().map(p => p.id);
        const ow = [
            { id: guild.roles.everyone, deny: [PermissionsBitField.Flags.ViewChannel] },
            { id: client.user.id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages, PermissionsBitField.Flags.ManageChannels] }
        ];
        todos.forEach(id => ow.push({ id, allow: [PermissionsBitField.Flags.ViewChannel, PermissionsBitField.Flags.SendMessages] }));
        
        const nome = `partida-${fila.modo}`;
        const texto = await guild.channels.create({ name: nome, type: ChannelType.GuildText, parent: cat.id, permissionOverwrites: ow });
        return { texto };
    } catch (e) { console.error(e); return null; }
}

// ===== FINALIZAR PARTIDA =====
async function finalizarPartida(guild, canal, fila, timeVencIdx, placar) {
    const vencedores = fila.times[timeVencIdx];
    const perdedores = fila.times.filter((_, i) => i !== timeVencIdx).flat();
    const mmrMedioV  = vencedores.reduce((a, p) => a + (db[p.id]?.mmr || 1000), 0) / vencedores.length;
    const mmrMedioP  = perdedores.reduce((a, p) => a + (db[p.id]?.mmr || 1000), 0) / perdedores.length;

    const resultadosVenc = [];
    const resultadosPerd = [];

    for (const p of vencedores) {
        const d = ensureUser(p.id, p.username);
        const { mmrChangeWinner } = calculateMMRChange(d.mmr, mmrMedioP);
        let rrChange = 0, note = "";

        if (d.points === -1) {
            d.placementMatches++; d.placementWins++;
            if (d.placementMatches >= 5) {
                if (d.placementWins >= 5)      d.points = 650;
                else if (d.placementWins >= 4) d.points = 375;
                else if (d.placementWins >= 3) d.points = 175;
                else if (d.placementWins >= 2) d.points = 75;
                else                            d.points = 0;
                rrChange = d.points;
                note = `Fim de MD5: ${getRank(d.points).name}`;
            } else note = `MD5: ${d.placementMatches}/5`;
        } else {
            const { rrGain, doubleRankUp, instantRankUp } = calculateRRChange(d, { points: 0, mmr: mmrMedioP });
            if (instantRankUp) {
                rrChange = instantRankUp.points - d.points;
                d.points = instantRankUp.points;
                note = `🚀 Instant Rank Up → ${instantRankUp.name}`;
            } else if (doubleRankUp) {
                const curIdx = ranks.findIndex(r => r.name === getRank(d.points).name);
                const skipTo = ranks[Math.min(curIdx + 2, ranks.length - 1)];
                rrChange = skipTo.points - d.points;
                d.points = skipTo.points;
                note = `⚡ Double Rank Up → ${skipTo.name}`;
            } else {
                rrChange = rrGain;
                d.points += rrGain;
                note = "";
            }
        }
        d.mmr += mmrChangeWinner;
        d.wins++; d.winstreak++;
        if (d.winstreak > d.maxWinstreak) d.maxWinstreak = d.winstreak;
        if (!d.history) d.history = [];
        d.history.unshift({ modo: fila.modo, resultado: "Vitória", rrChange, data: new Date().toLocaleString("pt-BR"), note });
        if (d.history.length > 10) d.history.pop();
        resultadosVenc.push({ p, rrChange, note });
    }

    for (const p of perdedores) {
        const d = ensureUser(p.id, p.username);
        const { mmrChangeLoser } = calculateMMRChange(mmrMedioV, d.mmr);
        let rrChange = 0, note = "";

        if (d.points === -1) {
            d.placementMatches++;
            if (d.placementMatches >= 5) {
                d.points = Math.max(0, Math.round((d.mmr / 1000) * 400));
                note = `Fim de MD5: ${getRank(d.points).name}`;
            } else note = `MD5: ${d.placementMatches}/5`;
        } else {
            const { rrLoss } = calculateRRChange({ points: 0, mmr: mmrMedioV, winstreak: 0 }, d);
            rrChange = rrLoss;
            d.points = Math.max(0, d.points + rrLoss);
        }
        d.mmr = Math.max(800, d.mmr + mmrChangeLoser);
        d.losses++; d.winstreak = 0;
        if (!d.history) d.history = [];
        d.history.unshift({ modo: fila.modo, resultado: "Derrota", rrChange, data: new Date().toLocaleString("pt-BR"), note });
        if (d.history.length > 10) d.history.pop();
        resultadosPerd.push({ p, rrChange, note });
    }

    saveDB();
    await atualizarTop1(guild);

    const muralChannel = guild.channels.cache.find(c => (c.name === "🏆・mural-ranked" || c.name === "mural-ranked") && c.type === ChannelType.GuildText);
    if (muralChannel) {
        const vMentions = vencedores.map(p => `<@${p.id}>`).join(" ");
        const pMentions = perdedores.map(p => `<@${p.id}>`).join(" ");
        let pontoGanhos = resultadosVenc.map(r => `<@${r.p.id}> **+${r.rrChange} RR**${r.note ? ` *(${r.note})*` : ""}`).join("\n");
        let pontoPerdidos = resultadosPerd.map(r => `<@${r.p.id}> **${r.rrChange} RR**${r.note ? ` *(${r.note})*` : ""}`).join("\n");
        const muralEmbed = new EmbedBuilder().setColor(0xf1c40f).setTitle(`🏁 Partida Finalizada — ${fila.modo.toUpperCase()}`).setDescription(`${vMentions}  **${placar}**  ${pMentions}\n\n💰 **Pontos ganhos:**\n${pontoGanhos}\n\n📉 **Pontos perdidos:**\n${pontoPerdidos}\n\n🏆 ${vMentions}`).setTimestamp();
        await muralChannel.send({ embeds: [muralEmbed] }).catch(() => {});
    }

    const logChannel = guild.channels.cache.find(c => c.name === "partidas-log" && c.type === ChannelType.GuildText);
    if (logChannel) {
        const logEmbed = new EmbedBuilder().setColor(0x57f287).setTitle(`📋 Log — ${fila.modo.toUpperCase()}`).addFields({ name: "🏆 Vencedores", value: resultadosVenc.map(r => `<@${r.p.id}> +${r.rrChange} RR`).join("\n") || "—" }, { name: "💀 Perdedores", value: resultadosPerd.map(r => `<@${r.p.id}> ${r.rrChange} RR`).join("\n") || "—" }, { name: "📊 Placar", value: placar }).setTimestamp();
        await logChannel.send({ embeds: [logEmbed] }).catch(() => {});
    }

    partidas.delete(canal.id);
    await canal.send("🧹 Canal deletado em 10 segundos.").catch(() => {});
    setTimeout(async () => { try { await canal.delete(); } catch {} }, 10000);
}

// ===== ENVIAR CONFIRMAÇÃO DE RESULTADO =====
async function enviarConfirmacao(canal, partida, timeVencIdx, placar, propostoPor) {
    const fila = partida.fila;
    const vencedores = fila.times[timeVencIdx];
    const perdedores = fila.times.filter((_, i) => i !== timeVencIdx).flat();
    const todos = fila.times.flat();
    const vMentions = vencedores.map(p => `<@${p.id}>`).join(", ");
    const pMentions = perdedores.map(p => `<@${p.id}>`).join(", ");
    const embed = new EmbedBuilder().setColor(0xf1c40f).setTitle("⚠️ Confirmar Resultado?").setDescription(`**Proposto por:** <@${propostoPor}>\n\n🏆 **Vencedor:** ${vMentions}\n💀 **Perdedor:** ${pMentions}\n📊 **Placar:** \`${placar}\`\n\nTodos os jogadores precisam confirmar ou contestar.`).setFooter({ text: `Aguardando confirmação de ${todos.length} jogadores...` });
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("conf_sim").setLabel("✅ Está certo").setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId("conf_nao").setLabel("❌ Contestar").setStyle(ButtonStyle.Danger));
    const msg = await canal.send({ content: todos.map(p => `<@${p.id}>`).join(" "), embeds: [embed], components: [row] });
    partida.pendente = { timeVencIdx, placar, propostoPor, confirmaVotos: new Set(), contestaVotos: new Set(), msgId: msg.id };
}

// ===== COMANDOS =====
const commands = [
    new SlashCommandBuilder().setName("rank").setDescription("Ver rank atual"),
    new SlashCommandBuilder().setName("top").setDescription("Leaderboard"),
    new SlashCommandBuilder().setName("inforanked").setDescription("Ver todos os ranks"),
    new SlashCommandBuilder().setName("historico").setDescription("Ver histórico de partidas").addUserOption(o => o.setName("user").setDescription("Jogador")),
    new SlashCommandBuilder().setName("profile").setDescription("Ver perfil").addUserOption(o => o.setName("user").setDescription("Jogador")),
    new SlashCommandBuilder().setName("regras").setDescription("Ver as regras do servidor"),
    new SlashCommandBuilder().setName("setupfilas").setDescription("Configurar canal de filas automáticas (Admin)"),
    new SlashCommandBuilder().setName("setupleaderboard").setDescription("Configurar canal de leaderboard automático (Admin)"),
    new SlashCommandBuilder().setName("adicionarpontos").setDescription("Adicionar RR (Admin)").addUserOption(o => o.setName("user").setDescription("Jogador").setRequired(true)).addIntegerOption(o => o.setName("quantidade").setDescription("Quantidade").setRequired(true)),
    new SlashCommandBuilder().setName("removerpontos").setDescription("Remover RR (Admin)").addUserOption(o => o.setName("user").setDescription("Jogador").setRequired(true)).addIntegerOption(o => o.setName("quantidade").setDescription("Quantidade").setRequired(true)),
    new SlashCommandBuilder().setName("resetseason").setDescription("Resetar season (Admin)"),
    new SlashCommandBuilder().setName("zerarjogador").setDescription("Zerar jogador (Admin)").addUserOption(o => o.setName("user").setDescription("Jogador").setRequired(true)),
    new SlashCommandBuilder().setName("revert").setDescription("Reverter última vitória (Dono/Host)").addUserOption(o => o.setName("user").setDescription("Jogador").setRequired(true)),
    new SlashCommandBuilder().setName("cancel").setDescription("Sair da fila ou cancelar sua partida"),
    new SlashCommandBuilder().setName("canceladm").setDescription("Cancelar partida forçado (Admin)"),
    new SlashCommandBuilder().setName("setarvitoria").setDescription("Forçar vitória a um jogador (Host)").addUserOption(o => o.setName("vencedor").setDescription("Jogador vencedor").setRequired(true)),
    new SlashCommandBuilder().setName("setarvitoriatime").setDescription("Forçar vitória de time (Host)").addIntegerOption(o => o.setName("time").setDescription("Número do time (1,2,3,4)").setRequired(true)),
].map(c => c.toJSON());

const rest = new REST({ version: "10" }).setToken(TOKEN);

// ===== AUTO-UPDATE LEADERBOARD & QUEUES =====
let leaderboardMsgId = null;
let leaderboardChannelId = null;

async function updateLeaderboard() {
    if (!leaderboardChannelId) return;
    try {
        const channel = await client.channels.fetch(leaderboardChannelId).catch(() => null);
        if (!channel) return;

        const sorted = Object.entries(db).filter(x => x[1].points !== -1).sort((a, b) => b[1].points - a[1].points).slice(0, 10);
        const embed = new EmbedBuilder().setColor(0x00ff00).setTitle("🏆 Top 10 Jogadores (Atualizado a cada 10m)");
        let desc = sorted.length ? "" : "Ninguém ranqueado ainda.";
        sorted.forEach((x, i) => {
            const r = getRank(x[1].points);
            const emote = getRankEmote(channel.guild, r.emote);
            desc += `**${i + 1}.** ${x[1].username || `<@${x[0]}>`} — ${x[1].points} RR ${emote}\n`;
        });
        embed.setDescription(desc).setTimestamp();

        if (leaderboardMsgId) {
            const msg = await channel.messages.fetch(leaderboardMsgId).catch(() => null);
            if (msg) return await msg.edit({ embeds: [embed] });
        }
        const newMsg = await channel.send({ embeds: [embed] });
        leaderboardMsgId = newMsg.id;
    } catch (e) { console.error("Erro ao atualizar leaderboard:", e); }
}

client.once("ready", async () => {
    console.log(`🤖 Online como ${client.user.tag}`);
    try {
        console.log("⏳ Registrando comandos globais...");
        await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
        console.log("✅ Comandos globais registrados com sucesso!");
    } catch (e) { console.error("❌ Erro ao registrar comandos:", e); }
    
    client.guilds.cache.forEach(guild => atualizarTop1(guild));

    // Inicia o loop de 10 minutos para o leaderboard
    setInterval(updateLeaderboard, 10 * 60 * 1000);
});

client.on("interactionCreate", async interaction => {
    const uid = interaction.user.id;
    const isAdmin = interaction.member?.permissions?.has(PermissionsBitField.Flags.Administrator) || uid === OWNER_ID || uid === OWNER_ID_2;

    if (interaction.isChatInputCommand()) {
        const cmd = interaction.commandName;

        if (cmd === "setupfilas") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            await interaction.reply("⏳ Criando filas automáticas...");
            const modos = ["1v1", "2v2", "3v3", "4v4"];
            for (const modo of modos) {
                const m = MODOS[modo];
                const fila = { modo, criadoPor: "Sistema", criadoPorId: "system", times: Array.from({ length: m.times }, () => []) };
                const msg = await interaction.channel.send({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) });
                filas.set(msg.id, fila);
            }
            return interaction.followUp("✅ Filas automáticas configuradas!");
        }

        if (cmd === "setupleaderboard") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            leaderboardChannelId = interaction.channelId;
            await updateLeaderboard();
            return interaction.reply("✅ Canal de Leaderboard configurado! Ele será atualizado a cada 10 minutos.");
        }

        if (cmd === "rank") {
            const d = ensureUser(uid, interaction.user.username);
            const r = getRank(d.points);
            const emote = getRankEmote(interaction.guild, r.emote);
            return interaction.reply(`Seu rank: **${r.name}** ${emote} (${d.points === -1 ? "MD5" : d.points + " RR"})`);
        }

        if (cmd === "top") {
            const sorted = Object.entries(db).filter(x => x[1].points !== -1).sort((a, b) => b[1].points - a[1].points).slice(0, 10);
            if (!sorted.length) return interaction.reply("Ninguém ranqueado ainda.");
            const embed = new EmbedBuilder().setColor(0x00ff00).setTitle("🏆 Top 10 Jogadores");
            let desc = "";
            sorted.forEach((x, i) => {
                const r = getRank(x[1].points);
                const emote = getRankEmote(interaction.guild, r.emote);
                desc += `**${i + 1}.** ${x[1].username || `<@${x[0]}>`} — ${x[1].points} RR ${emote}\n`;
            });
            embed.setDescription(desc);
            return interaction.reply({ embeds: [embed] });
        }

        if (cmd === "inforanked") {
            const embed = new EmbedBuilder().setColor(0x5865f2).setTitle("📊 Informações de Ranks").setDescription("Aqui estão todos os ranks e os pontos necessários para alcançá-los:");
            ranks.forEach(r => {
                if (r.points !== -1) {
                    const emote = getRankEmote(interaction.guild, r.emote);
                    embed.addFields({ name: `${emote} ${r.name}`, value: `A partir de **${r.points} RR**`, inline: true });
                }
            });
            return interaction.reply({ embeds: [embed] });
        }

        if (cmd === "profile") {
            const user = interaction.options.getUser("user") || interaction.user;
            const d = ensureUser(user.id, user.username);
            const r = getRank(d.points);
            const emote = getRankEmote(interaction.guild, r.emote);
            const winrate = (d.wins + d.losses) > 0 ? ((d.wins / (d.wins + d.losses)) * 100).toFixed(1) : 0;
            const embed = new EmbedBuilder().setColor(0x2b2d31).setTitle(`👤 Perfil de ${user.username}`).setThumbnail(user.displayAvatarURL()).addFields({ name: "Rank", value: `${emote} ${r.name}`, inline: true }, { name: "Pontos", value: `${d.points === -1 ? "MD5" : d.points + " RR"}`, inline: true }, { name: "MMR", value: `${d.mmr}`, inline: true }, { name: "Vitórias", value: `${d.wins}`, inline: true }, { name: "Derrotas", value: `${d.losses}`, inline: true }, { name: "Winrate", value: `${winrate}%`, inline: true }, { name: "Winstreak Atual", value: `${d.winstreak}`, inline: true }, { name: "Maior Winstreak", value: `${d.maxWinstreak}`, inline: true });
            return interaction.reply({ embeds: [embed] });
        }

        if (cmd === "historico") {
            const user = interaction.options.getUser("user") || interaction.user;
            const d = ensureUser(user.id, user.username);
            if (!d.history || d.history.length === 0) return interaction.reply(`O jogador **${user.username}** não possui histórico de partidas.`);
            const embed = new EmbedBuilder().setColor(0x5865f2).setTitle(`📜 Histórico de ${user.username}`).setThumbnail(user.displayAvatarURL());
            let desc = "";
            d.history.slice(0, 10).forEach((h, i) => {
                const emoji = h.resultado === "Vitória" ? "✅" : "❌";
                const rr = h.rrChange >= 0 ? `+${h.rrChange}` : `${h.rrChange}`;
                desc += `**${i + 1}.** ${emoji} **${h.resultado}** (${h.modo}) - \`${rr} RR\`\n📅 *${h.data}* ${h.note ? `\n└ *${h.note}*` : ""}\n\n`;
            });
            embed.setDescription(desc);
            return interaction.reply({ embeds: [embed] });
        }

        if (cmd === "regras") {
            const embed = new EmbedBuilder()
                .setColor(0x5865f2)
                .setTitle("👋 Boas-vindas")
                .setDescription(
                    "Para evitar conflitos e desentendimentos, siga as regras abaixo:\n\n" +
                    "**📌 OBRIGATÓRIO**\n" +
                    "• Informar MD antes de iniciar (MD3 x MD5 = MD4 / MD5 x MD7 = MD6 E ETC...)\n" +
                    "• Utilizar emotes não permitidos na partida (so soco)\n" +
                    "• Bugar emotes utilizando taunt\n" +
                    "• Utilizar skin poluente em qualquer mapa\n" +
                    "• Utilizar nick invisivel em qualquer ranked\n\n" +
                    "**📝 OBSERVAÇÕES**\n" +
                    "• Se o jogador morrer parado nos primeiros 30s de jogo a partida e anulada.\n" +
                    "• Se o jogador se matar no meio da ranked por bug de soco ou breck a partida também anula não pode se matar em caso de possível morte, exemplo: ndk rafis ou qualquer burla\n\n" +
                    "**⏳ INTERVALO**\n" +
                    "• Caso não seja informado um motivo o intervalo será apenas de 5 minutos e 1p será contabilizado para o adversário\n\n" +
                    "**⚖️ QUEBRA DE REGRA**\n" +
                    "• O round deve ser pedido na fila com o motivo.\n" +
                    "• Caso um jogador jogue ate o fim e seu time tenha sido puxado ou bugado a partida seguira normalmente caso ele não se mate no laser, por ping e obrigatório anular.\n\n" +
                    "**🚫 PROIBIDO**\n" +
                    "• Criar REGRAS não existentes no servidor com proposito de enganar o adversario"
                );
            return interaction.reply({ embeds: [embed] });
        }

        if (cmd === "canceladm") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            const partida = partidas.get(interaction.channelId);
            if (!partida) return interaction.reply("Sem partida ativa neste canal.");
            partidas.delete(interaction.channelId);
            await interaction.reply("⚠️ Partida cancelada por admin.");
            setTimeout(async () => { try { await interaction.channel.delete(); } catch {} }, 5000);
            return;
        }

        if (cmd === "cancel") {
            const emFila = estaEmAlgumaFila(uid);
            if (emFila) {
                if (emFila.fila.criadoPorId === "system") {
                    const tIdx = encontrarTime(emFila.fila, uid);
                    emFila.fila.times[tIdx] = emFila.fila.times[tIdx].filter(p => p.id !== uid);
                    const msg = await interaction.channel.messages.fetch(emFila.msgId).catch(() => null);
                    if (msg) await msg.edit({ embeds: [buildFilaEmbed(emFila.fila)], components: buildFilaButtons(emFila.fila) });
                    return interaction.reply({ content: "✅ Você saiu da fila.", ephemeral: true });
                }
                if (emFila.fila.criadoPorId === uid) {
                    filas.delete(emFila.msgId); return interaction.reply("✅ Fila cancelada."); 
                }
                const tIdx = encontrarTime(emFila.fila, uid);
                emFila.fila.times[tIdx] = emFila.fila.times[tIdx].filter(p => p.id !== uid);
                const msg = await interaction.channel.messages.fetch(emFila.msgId).catch(() => null);
                if (msg) await msg.edit({ embeds: [buildFilaEmbed(emFila.fila)], components: buildFilaButtons(emFila.fila) });
                return interaction.reply({ content: "✅ Você saiu da fila.", ephemeral: true });
            }
            const emPartida = estaEmAlgumaPartida(uid);
            if (emPartida) {
                partidas.delete(emPartida.chId);
                const canal = interaction.guild.channels.cache.get(emPartida.chId);
                await interaction.reply({ content: "✅ Você saiu da partida. O canal será deletado em 5 segundos.", ephemeral: true });
                if (canal) { await canal.send("⚠️ Partida cancelada por um jogador. Canal deletado em 5s."); setTimeout(async () => { try { await canal.delete(); } catch {} }, 5000); }
                return;
            }
            return interaction.reply({ content: "❌ Você não está em nenhuma fila ou partida ativa.", ephemeral: true });
        }
        
        if (cmd === "adicionarpontos") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            const user = interaction.options.getUser("user"), qtd = interaction.options.getInteger("quantidade");
            const d = ensureUser(user.id, user.username);
            if (d.points === -1) d.points = 0; d.points += qtd; saveDB();
            await atualizarTop1(interaction.guild);
            return interaction.reply(`✅ +${qtd} RR para **${user.username}**. Total: ${d.points}`);
        }
        if (cmd === "removerpontos") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            const user = interaction.options.getUser("user"), qtd = interaction.options.getInteger("quantidade");
            const d = ensureUser(user.id, user.username);
            d.points = Math.max(0, (d.points === -1 ? 0 : d.points) - qtd); saveDB();
            await atualizarTop1(interaction.guild);
            return interaction.reply(`✅ -${qtd} RR de **${user.username}**. Total: ${d.points}`);
        }
        if (cmd === "zerarjogador") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            const user = interaction.options.getUser("user");
            db[user.id] = { points: -1, mmr: 1000, wins: 0, losses: 0, winstreak: 0, maxWinstreak: 0, placementMatches: 0, placementWins: 0, tournamentWins: 0, username: user.username, history: [] }; saveDB();
            await atualizarTop1(interaction.guild);
            return interaction.reply(`✅ **${user.username}** zerado.`);
        }
        if (cmd === "resetseason") {
            if (!isAdmin) return interaction.reply({ content: "Sem permissão.", ephemeral: true });
            seasonData.history[seasonData.currentSeason] = JSON.parse(JSON.stringify(db));
            seasonData.currentSeason++; saveSeason();
            for (const id in db) { const d = db[id]; d.points = -1; d.placementMatches = 0; d.placementWins = 0; d.winstreak = 0; d.mmr = Math.round(d.mmr * 0.9 + 100); }
            saveDB(); await atualizarTop1(interaction.guild);
            return interaction.reply("🔥 **Season resetada!** Todos voltaram para Unranked. MMR preservado para nova MD5.");
        }
        if (cmd === "revert") {
            if (uid !== OWNER_ID && !isHost(uid)) return interaction.reply({ content: "❌ Sem permissão.", ephemeral: true });
            const user = interaction.options.getUser("user");
            const d = db[user.id];
            if (!d?.history?.length) return interaction.reply("Sem histórico para reverter.");
            const last = d.history[0];
            if (last.resultado !== "Vitória") return interaction.reply("A última partida não foi uma vitória.");
            d.points -= last.rrChange;
            if (d.points < 0) d.points = 0;
            d.wins = Math.max(0, d.wins - 1);
            d.winstreak = Math.max(0, d.winstreak - 1);
            if (last.note?.includes("MD5")) { d.placementMatches = Math.max(0, d.placementMatches - 1); d.placementWins = Math.max(0, d.placementWins - 1); }
            d.history.shift(); saveDB(); await atualizarTop1(interaction.guild);
            return interaction.reply(`✅ Última vitória de **${user.username}** revertida. (-${last.rrChange} RR)`);
        }
        if (cmd === "setarvitoriatime") {
            if (!isHost(uid)) return interaction.reply({ content: "❌ Apenas hosts podem usar.", ephemeral: true });
            const timeIdx = interaction.options.getInteger("time") - 1;
            const partida = partidas.get(interaction.channelId);
            if (!partida) return interaction.reply("Sem partida ativa neste canal.");
            await interaction.reply(`✅ Vitória forçada para **${TEAM_LABELS[timeIdx]}** por <@${uid}>.`);
            await finalizarPartida(interaction.guild, interaction.channel, partida.fila, timeIdx, "Forçado pelo Host");
        }
        if (cmd === "setarvitoria") {
            if (!isHost(uid)) return interaction.reply({ content: "❌ Apenas hosts podem usar.", ephemeral: true });
            const vencedor = interaction.options.getUser("vencedor");
            const emPartida = estaEmAlgumaPartida(vencedor.id);
            if (!emPartida) return interaction.reply({ content: "❌ Este jogador não está em nenhuma partida ativa.", ephemeral: true });
            const timeVencIdx = emPartida.partida.fila.times.findIndex(t => t.find(pl => pl.id === vencedor.id));
            await interaction.reply(`✅ Vitória forçada para <@${vencedor.id}> por <@${uid}>.`);
            await finalizarPartida(interaction.guild, interaction.guild.channels.cache.get(emPartida.chId), emPartida.partida.fila, timeVencIdx, "Forçado pelo Host");
        }
    }

    if (!interaction.isButton()) return;
    const cid = interaction.customId;

    if (cid === "spam_sim" || cid === "spam_continuar") {
        const pendente = acoesPendentes.get(uid);
        if (!pendente) return interaction.reply({ content: "Ação expirada.", ephemeral: true });
        if (cid === "spam_sim") {
            const emFila = estaEmAlgumaFila(uid);
            if (emFila) { 
                if (emFila.fila.criadoPorId === "system") {
                    const tIdx = encontrarTime(emFila.fila, uid);
                    emFila.fila.times[tIdx] = emFila.fila.times[tIdx].filter(p => p.id !== uid);
                    const msg = await interaction.guild.channels.cache.get(interaction.channelId).messages.fetch(emFila.msgId).catch(() => null);
                    if (msg) await msg.edit({ embeds: [buildFilaEmbed(emFila.fila)], components: buildFilaButtons(emFila.fila) });
                } else if (emFila.fila.criadoPorId === uid) filas.delete(emFila.msgId); 
                else { const tIdx = encontrarTime(emFila.fila, uid); emFila.fila.times[tIdx] = emFila.fila.times[tIdx].filter(p => p.id !== uid); } 
            }
            const emPartida = estaEmAlgumaPartida(uid);
            if (emPartida) { partidas.delete(emPartida.chId); const canal = interaction.guild.channels.cache.get(emPartida.chId); if (canal) { await canal.send("⚠️ Partida cancelada para iniciar uma nova. Canal deletado em 5s."); setTimeout(async () => { try { await canal.delete(); } catch {} }, 5000); } }
            
            if (pendente.tipo === 'entrar') {
                const { msgId, tIdx } = pendente.dados; const fila = filas.get(msgId); if (!fila) return interaction.update({ content: "❌ Fila não existe mais.", components: [] }); fila.times[tIdx].push({ id: uid, username: interaction.user.username }); await interaction.update({ content: "✅ Você entrou na fila!", components: [] });
                if (filaCheou(fila)) {
                    const copiaFila = JSON.parse(JSON.stringify(fila));
                    if (fila.criadoPorId !== "system") filas.delete(msgId);
                    else { fila.times = Array.from({ length: MODOS[fila.modo].times }, () => []); } // Reseta fila automática
                    const canais = await criarCanaisPartida(interaction.guild, copiaFila); if (canais) { partidas.set(canais.texto.id, { fila: copiaFila, pendente: null, tentativas: 0 }); const embedP = new EmbedBuilder().setColor(0x5865f2).setTitle(`⚔️ Partida ${copiaFila.modo.toUpperCase()} Iniciada!`).setDescription("Joguem e depois cliquem em quem ganhou!"); for (let i = 0; i < copiaFila.times.length; i++) embedP.addFields({ name: TEAM_LABELS[i], value: copiaFila.times[i].map(p => `<@${p.id}>`).join(", "), inline: true }); await canais.texto.send({ content: copiaFila.times.flat().map(p => `<@${p.id}>`).join(" "), embeds: [embedP], components: buildResultadoBtns(copiaFila) }); }
                    if (fila.criadoPorId === "system") { const msg = await interaction.channel.messages.fetch(msgId).catch(() => null); if (msg) await msg.edit({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) }); }
                } else { const msg = await interaction.channel.messages.fetch(msgId).catch(() => null); if (msg) await msg.edit({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) }); }
            }
        } else await interaction.update({ content: "✅ Ação cancelada.", components: [] });
        acoesPendentes.delete(uid); return;
    }

    if (filas.has(interaction.message.id)) {
        const fila = filas.get(interaction.message.id);
        if (cid === "fs") { 
            const tIdx = encontrarTime(fila, uid); if (tIdx === -1) return interaction.reply({ content: "Você não está nesta fila.", ephemeral: true }); 
            fila.times[tIdx] = fila.times[tIdx].filter(p => p.id !== uid); 
            return interaction.update({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) }); 
        }
        if (cid.startsWith("fe_")) {
            const tIdx = parseInt(cid.split("_")[1]); if (encontrarTime(fila, uid) !== -1) return interaction.reply({ content: "Você já está nesta fila.", ephemeral: true });
            const emFila = estaEmAlgumaFila(uid); const emPartida = estaEmAlgumaPartida(uid);
            if (emFila || emPartida) { acoesPendentes.set(uid, { tipo: 'entrar', dados: { msgId: interaction.message.id, tIdx } }); const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("spam_sim").setLabel("Sim, sair da outra").setStyle(ButtonStyle.Danger), new ButtonBuilder().setCustomId("spam_continuar").setLabel("Não, manter atual").setStyle(ButtonStyle.Secondary)); return interaction.reply({ content: "⚠️ Você já está em uma fila/partida. Deseja sair dela para entrar nesta?", components: [row], ephemeral: true }); }
            
            fila.times[tIdx].push({ id: uid, username: interaction.user.username });
            if (filaCheou(fila)) {
                const copiaFila = JSON.parse(JSON.stringify(fila));
                if (fila.criadoPorId !== "system") filas.delete(interaction.message.id);
                else { fila.times = Array.from({ length: MODOS[fila.modo].times }, () => []); } // Reseta fila automática
                
                await interaction.update({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) });
                const canais = await criarCanaisPartida(interaction.guild, copiaFila); 
                if (canais) { 
                    partidas.set(canais.texto.id, { fila: copiaFila, pendente: null, tentativas: 0 }); 
                    const embedP = new EmbedBuilder().setColor(0x5865f2).setTitle(`⚔️ Partida ${copiaFila.modo.toUpperCase()} Iniciada!`).setDescription("Joguem e depois cliquem em quem ganhou!"); 
                    for (let i = 0; i < copiaFila.times.length; i++) embedP.addFields({ name: TEAM_LABELS[i], value: copiaFila.times[i].map(p => `<@${p.id}>`).join(", "), inline: true }); 
                    await canais.texto.send({ content: copiaFila.times.flat().map(p => `<@${p.id}>`).join(" "), embeds: [embedP], components: buildResultadoBtns(copiaFila) }); 
                }
            } else await interaction.update({ embeds: [buildFilaEmbed(fila)], components: buildFilaButtons(fila) });
        }
    }

    if (partidas.has(interaction.channelId)) {
        const p = partidas.get(interaction.channelId);
        if (cid.startsWith("rt_")) { if (p.pendente) return interaction.reply({ content: "Já existe uma confirmação pendente.", ephemeral: true }); const tIdx = parseInt(cid.split("_")[1]); const modal = new ModalBuilder().setCustomId(`modal_placar_${tIdx}`).setTitle("Informar Placar"); const input = new TextInputBuilder().setCustomId("placar_input").setLabel("Qual foi o placar? (ex: 13-5)").setStyle(TextInputStyle.Short).setRequired(true); modal.addComponents(new ActionRowBuilder().addComponents(input)); await interaction.showModal(modal); }
        if (cid === "conf_sim" || cid === "conf_nao") {
            if (!p.pendente) return interaction.reply({ content: "Nenhuma confirmação pendente.", ephemeral: true }); const todos = p.fila.times.flat(); if (!todos.find(pl => pl.id === uid)) return interaction.reply({ content: "Você não faz parte desta partida.", ephemeral: true });
            if (cid === "conf_sim") { p.pendente.confirmaVotos.add(uid); p.pendente.contestaVotos.delete(uid); } else { p.pendente.contestaVotos.add(uid); p.pendente.confirmaVotos.delete(uid); }
            if (p.pendente.contestaVotos.size > 0) { await interaction.reply("❌ Resultado contestado! Chamem um host para resolver."); p.pendente = null; return; }
            if (p.pendente.confirmaVotos.size >= todos.length) { await interaction.update({ content: "✅ Resultado confirmado por todos!", embeds: [], components: [] }); await finalizarPartida(interaction.guild, interaction.channel, p.fila, p.pendente.timeVencIdx, p.pendente.placar); } else { const restam = todos.length - p.pendente.confirmaVotos.size; const embed = EmbedBuilder.from(interaction.message.embeds[0]).setFooter({ text: `Aguardando confirmação de ${restam} jogadores...` }); await interaction.update({ embeds: [embed] }); }
        }
    }
});

client.on("interactionCreate", async interaction => {
    if (!interaction.isModalSubmit()) return;
    if (interaction.customId.startsWith("modal_placar_")) {
        const tIdx = parseInt(interaction.customId.split("_")[2]); const placar = interaction.fields.getTextInputValue("placar_input"); const p = partidas.get(interaction.channelId); if (!p) return interaction.reply({ content: "Partida não encontrada.", ephemeral: true }); await interaction.reply({ content: "Confirmação enviada!", ephemeral: true }); await enviarConfirmacao(interaction.channel, p, tIdx, placar, interaction.user.id);
    }
});

client.login(TOKEN);
