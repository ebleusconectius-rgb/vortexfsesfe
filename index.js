const {
  Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder,
  ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, UserSelectMenuBuilder,
  PermissionFlagsBits, ChannelType, Events, ModalBuilder,
  TextInputBuilder, TextInputStyle,
} = require('discord.js');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
  ],
});

// =============================================
//         CONFIGURAÇÕES - EDITE AQUI
// =============================================
const config = {
  token: process.env.TOKEN,                // Token do bot (variável de ambiente)
  guildId: '1464109338669875354',      // ID do seu servidor
  staffRoleId: '1466600607388274903',   // ID do cargo Staff/Suporte
  categoryId: '1474884492954177536',      // ID da categoria onde os tickets serão criados
  logChannelId: '1469586348141969520',   // ID do canal de logs

  colorPrimary: 0xFFD700,
  colorSuccess: 0x00FF88,
  colorDanger:  0xFF4444,
  colorInfo:    0x5865F2,
  colorWarn:    0xFFA500,

  logoUrl:   null,
  bannerUrl: 'https://cdn.discordapp.com/attachments/1391958093818237088/1494948124366606448/2820ed69-95bf-457e-90c2-da0597085f26.jfif?ex=69e4766f&is=69e324ef&hm=0f97acf05088f2fbde780e4d507368b9c60ea3e80efd7b9efaef6f9697b33230&',

  storeName: '⚡ Vortex Store',
};

// =============================================
//         ESTADO DOS TICKETS (MEMÓRIA)
// =============================================
const openTickets = new Map();
const ticketData  = new Map();

// =============================================
//              OPÇÕES DE TICKET
// =============================================
const ticketOptions = [
  { label: 'Dúvidas',       description: 'Dúvidas em geral',           value: 'duvidas',  emoji: '❓' },
  { label: 'Problema/Erro', description: 'Problemas em geral',          value: 'problema', emoji: '❌' },
  { label: 'Comprar',       description: 'Comprar produto fora do site', value: 'comprar',  emoji: '💰' },
  { label: 'Outro',         description: 'Atendimento específico',       value: 'outro',    emoji: '📝' },
];

function isStaff(member) {
  return member.roles.cache.has(config.staffRoleId) || member.permissions.has(PermissionFlagsBits.Administrator);
}

// =============================================
//            EMBED DO PAINEL PRINCIPAL
// =============================================
function buildPanelEmbed() {
  return new EmbedBuilder()
    .setTitle('🎫 Atendimento ao Cliente')
    .setDescription(
      '> Nossa equipe está pronta para oferecer **suporte rápido e eficiente** em questões técnicas e administrativas.\n' +
      '> Para garantir a eficiência do atendimento, solicitamos a **máxima clareza** ao descrever seu chamado.\n\n' +
      'Selecione a opção que melhor se encaixa na sua necessidade no menu abaixo, o atendimento deve ser utilizado **exclusivamente** para assuntos relacionados aos nossos produtos.'
    )
    .setImage(config.bannerUrl)
    .setColor(config.colorPrimary)
    .addFields({ name: '🕐 Horário de Atendimento:', value: '• De **Segunda a Sexta** das **13:00** até as **22:00**\n• De **Sábado a Domingo** das **13:00** até as **22:00**' })
    .setFooter({ text: config.storeName, iconURL: config.logoUrl })
    .setTimestamp();
}

function buildPanelSelect() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('ticket_select')
      .setPlaceholder('Selecione seu atendimento')
      .addOptions(ticketOptions.map(o => ({ label: o.label, description: o.description, value: o.value, emoji: o.emoji })))
  );
}

// =============================================
//       EMBED DENTRO DO TICKET
// =============================================
function buildTicketEmbed(user, type) {
  const opt = ticketOptions.find(o => o.value === type);
  return new EmbedBuilder()
    .setTitle(`${config.storeName} | Sistema de Ticket`)
    .setDescription(`> **${opt?.emoji ?? '🎫'} Motivo:** ${opt?.label ?? 'Desconhecido'}\n\nSistema de ticket, aguarde ser atendido.`)
    .setColor(config.colorPrimary)
    .setThumbnail(config.logoUrl)
    .addFields(
      { name: '👤 Usuário', value: `<@${user.id}> (${user.tag})`, inline: true },
      { name: '📋 Tipo',    value: opt?.label ?? 'N/A',            inline: true },
      { name: '📅 Aberto',  value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: false },
    )
    .setFooter({ text: 'Vortex Store — Suporte', iconURL: config.logoUrl });
}

function buildTicketButtons(claimed = false, claimerName = null) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('ticket_claim')
      .setLabel(claimed ? `✅ Assumido por ${claimerName}` : 'Assumir Ticket')
      .setStyle(ButtonStyle.Success)
      .setDisabled(claimed),
    new ButtonBuilder()
      .setCustomId('ticket_close')
      .setLabel('Fechar Ticket')
      .setEmoji('🔒')
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId('sp_open_panel')
      .setLabel('Painel Staff')
      .setEmoji('🛡️')
      .setStyle(ButtonStyle.Secondary),
  );
}

// =============================================
//   PAINEL STAFF COMPLETO (2 linhas de botões)
// =============================================
function buildStaffPanelRows() {
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('sp_claim').setLabel('Assumir Ticket').setEmoji('✅').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('sp_close').setLabel('Fechar Ticket').setEmoji('🔒').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('sp_add_user').setLabel('Adicionar Pessoa').setEmoji('➕').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('sp_create_call').setLabel('Criar Call').setEmoji('📞').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('sp_rename').setLabel('Renomear').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
  );
  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('sp_transfer').setLabel('Transferir').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('sp_add_note').setLabel('Adicionar Nota').setEmoji('📝').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('sp_transcript').setLabel('Gerar Transcrição').setEmoji('📄').setStyle(ButtonStyle.Secondary),
  );
  return [row1, row2];
}

// =============================================
//   HELPER: resolver dados do ticket
//   (funciona tanto do canal do cliente quanto do canal staff)
// =============================================
function resolveTicket(channelId) {
  const data = ticketData.get(channelId);
  if (!data) return { data: null, ticketChannelId: channelId };
  return { data, ticketChannelId: channelId };
}

// =============================================
//         CRIAR CANAL DE TICKET
// =============================================
async function createTicket(interaction, type) {
  const guild = interaction.guild;
  const user  = interaction.user;

  if (openTickets.has(user.id)) {
    // openTickets é apagado imediatamente ao fechar — se ainda existe aqui, ticket está realmente ativo
    const existingChannelId = openTickets.get(user.id);
    const existing = guild.channels.cache.get(existingChannelId);
    if (existing) {
      return interaction.reply({ content: `⚠️ Você já tem um ticket aberto: <#${existingChannelId}>`, ephemeral: true });
    }
    // Canal já foi deletado mas entrada ficou — limpa
    openTickets.delete(user.id);
  }

  const opt         = ticketOptions.find(o => o.value === type);
  const channelName = `ticket-${user.username.toLowerCase().replace(/[^a-z0-9]/g, '')}-${type}`;

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    parent: config.categoryId || null,
    permissionOverwrites: [
      { id: guild.id,           deny:  [PermissionFlagsBits.ViewChannel] },
      { id: user.id,            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      { id: config.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages] },
      { id: client.user.id,     allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageMessages] },
    ],
  });

  openTickets.set(user.id, channel.id);
  ticketData.set(channel.id, {
    userId: user.id, type, claimedBy: null,
    createdAt: new Date(), notes: [], voiceChannelId: null,
  });

  // Mensagem no canal — embed visível pra todos + botões
  await channel.send({
    content: `<@${user.id}> | <@&${config.staffRoleId}>`,
    embeds: [buildTicketEmbed(user, type)],
    components: [buildTicketButtons()],
  });

  await interaction.reply({ content: `✅ Ticket criado! <#${channel.id}>`, ephemeral: true });
  logAction(guild, '🎫 Novo ticket', `Usuário: <@${user.id}> — Tipo: **${opt?.label}** — Canal: <#${channel.id}>`, config.colorPrimary);
}

// =============================================
//        FECHAR TICKET (com confirmação)
// =============================================
async function closeTicket(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Este canal não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('confirm_delete_yes').setLabel('Confirmar').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('confirm_delete_no').setLabel('Cancelar').setStyle(ButtonStyle.Secondary),
  );

  return interaction.reply({
    embeds: [new EmbedBuilder()
      .setTitle('🔒 Fechar Ticket')
      .setDescription('Tem certeza que deseja **fechar e deletar** este ticket?\nEle será removido em **5 segundos** após confirmação.')
      .setColor(config.colorDanger)],
    components: [row],
  });
}

async function doDeleteTicket(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  await interaction.update({
    embeds: [new EmbedBuilder().setDescription('🗑️ Ticket sendo deletado em **5 segundos**...').setColor(config.colorDanger)],
    components: [],
  });

  // Liberar o cliente IMEDIATAMENTE para abrir novo ticket
  openTickets.delete(data.userId);
  // NÃO apaga ticketData aqui — será apagado só após o canal ser deletado

  logAction(interaction.guild, '🗑️ Ticket deletado',
    `Canal: **${channel.name}** — Usuário: <@${data.userId}> — Por: <@${interaction.user.id}>`, config.colorDanger);

  // Notificar o cliente por DM
  const ticketUser = await client.users.fetch(data.userId).catch(() => null);
  if (ticketUser) {
    const opt = ticketOptions.find(o => o.value === data.type);
    ticketUser.send({ embeds: [new EmbedBuilder()
      .setTitle('🔒 Ticket Encerrado')
      .setDescription(`Seu ticket do tipo **${opt?.label ?? 'N/A'}** foi encerrado.\nObrigado por entrar em contato com a **${config.storeName}**!\nCaso precise de ajuda novamente, basta abrir um novo ticket. ✅`)
      .setColor(config.colorDanger)
      .setThumbnail(config.logoUrl)
      .setFooter({ text: config.storeName, iconURL: config.logoUrl })
      .setTimestamp()
    ]}).catch(() => {});
  }

  setTimeout(async () => {
    if (data.voiceChannelId) {
      const vc = interaction.guild.channels.cache.get(data.voiceChannelId);
      if (vc) await vc.delete().catch(() => {});
    }
    ticketData.delete(channel.id);
    await channel.delete().catch(() => {});
  }, 5000);
}

// =============================================
//              ASSUMIR TICKET
// =============================================
async function claimTicket(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff pode assumir tickets.', ephemeral: true });
  if (data.claimedBy) return interaction.reply({ content: `❌ Ticket já assumido por <@${data.claimedBy}>.`, ephemeral: true });

  data.claimedBy = interaction.user.id;

  const messages = await channel.messages.fetch({ limit: 20 });
  const ticketMsg = messages.find(m => m.author.id === client.user.id && m.components[0]?.components[0]?.data?.custom_id === 'ticket_claim');
  if (ticketMsg) await ticketMsg.edit({ components: [buildTicketButtons(true, interaction.user.username)] }).catch(() => {});

  await interaction.reply({ embeds: [new EmbedBuilder().setDescription(`✅ Ticket assumido por <@${interaction.user.id}>`).setColor(config.colorSuccess)] });
  logAction(interaction.guild, '👋 Ticket assumido', `Canal: <#${channel.id}> — Por: <@${interaction.user.id}>`, config.colorSuccess);
}

// =============================================
//         ADICIONAR PESSOA AO TICKET
// =============================================
async function addUserToTicket(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });

  const embed = new EmbedBuilder()
    .setTitle('➕ Adicionar Pessoa ao Ticket')
    .setDescription('Selecione o usuário abaixo:')
    .setColor(config.colorPrimary);

  const selectRow = new ActionRowBuilder().addComponents(
    new UserSelectMenuBuilder()
      .setCustomId('select_add_user')
      .setPlaceholder('Selecione um usuário para adicionar ao ticket')
      .setMinValues(1)
      .setMaxValues(1)
  );

  return interaction.reply({ embeds: [embed], components: [selectRow], ephemeral: true });
}

async function handleAddUser(interaction) {
  // Handler para o UserSelectMenu
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  const selectedUserId = interaction.values[0];
  const member = await interaction.guild.members.fetch(selectedUserId).catch(() => null);
  if (!member) return interaction.reply({ content: '❌ Usuário não encontrado.', ephemeral: true });

  await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });

  await interaction.update({
    embeds: [new EmbedBuilder().setDescription(`✅ <@${member.id}> foi adicionado ao ticket com sucesso!`).setColor(config.colorSuccess)],
    components: [],
  });

  await channel.send({ embeds: [new EmbedBuilder().setDescription(`➕ <@${member.id}> foi adicionado ao ticket por <@${interaction.user.id}>.`).setColor(config.colorSuccess)] });
  logAction(interaction.guild, '➕ Usuário adicionado', `Canal: <#${channel.id}> — Adicionado: <@${member.id}> — Por: <@${interaction.user.id}>`, config.colorSuccess);
}

// =============================================
//           CRIAR CALL PARA O TICKET
// =============================================
async function createCall(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;
  if (data.voiceChannelId) return interaction.reply({ content: '❌ Já existe uma call ativa neste ticket.', ephemeral: true });

  const guild = interaction.guild;
  const vc = await guild.channels.create({
    name: `📞 ${interaction.channel.name}`,
    type: ChannelType.GuildVoice,
    parent: config.categoryId || null,
    permissionOverwrites: [
      { id: guild.id,           deny:  [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect] },
      { id: data.userId,        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak] },
      { id: config.staffRoleId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.Speak, PermissionFlagsBits.MuteMembers] },
      { id: client.user.id,     allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.Connect, PermissionFlagsBits.ManageChannels] },
    ],
  });

  data.voiceChannelId = vc.id;

  const closeCallRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('sp_close_call').setLabel('Encerrar Call').setEmoji('📵').setStyle(ButtonStyle.Danger)
  );

  await interaction.reply({
    embeds: [new EmbedBuilder().setTitle('📞 Call Criada!').setDescription(`Canal de voz criado: <#${vc.id}>\nApenas o dono do ticket e a staff têm acesso.`).setColor(config.colorInfo)],
    components: [closeCallRow],
  });
  logAction(guild, '📞 Call criada', `Canal: <#${vc.id}> — Ticket: <#${interaction.channel.id}> — Por: <@${interaction.user.id}>`, config.colorInfo);
}

async function closeCall(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });
  const { data } = resolveTicket(interaction.channel.id);
  if (!data?.voiceChannelId) return interaction.reply({ content: '❌ Nenhuma call ativa neste ticket.', ephemeral: true });

  const vc = interaction.guild.channels.cache.get(data.voiceChannelId);
  if (vc) await vc.delete().catch(() => {});
  data.voiceChannelId = null;

  await interaction.reply({ content: '📵 Call encerrada com sucesso.' });
}

// =============================================
//           RENOMEAR TICKET
// =============================================
async function renameTicket(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });

  const modal = new ModalBuilder().setCustomId('modal_rename').setTitle('✏️ Renomear Ticket');
  modal.addComponents(new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId('rename_input').setLabel('Novo nome do canal').setPlaceholder('Ex: ticket-vip-compra').setStyle(TextInputStyle.Short).setMaxLength(50).setRequired(true)
  ));
  await interaction.showModal(modal);
}

async function handleRename(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  const newName = interaction.fields.getTextInputValue('rename_input').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').substring(0, 50);
  const oldName = channel.name;
  await channel.setName(newName);

  await interaction.reply({ embeds: [new EmbedBuilder().setDescription(`✏️ Canal renomeado de **${oldName}** para **${newName}** por <@${interaction.user.id}>.`).setColor(config.colorWarn)] });
  logAction(interaction.guild, '✏️ Ticket renomeado', `De: **${oldName}** → **${newName}** — Por: <@${interaction.user.id}>`, config.colorWarn);
}

// =============================================
//         TRANSFERIR TICKET (para outro staff)
// =============================================
async function transferTicket(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });

  const modal = new ModalBuilder().setCustomId('modal_transfer').setTitle('🔄 Transferir Ticket');
  modal.addComponents(new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId('transfer_input').setLabel('@ do staff que vai receber').setPlaceholder('Ex: @nome ou nome#0000 ou ID').setStyle(TextInputStyle.Short).setRequired(true)
  ));
  await interaction.showModal(modal);
}

async function handleTransfer(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  const tinput = interaction.fields.getTextInputValue('transfer_input').trim();
  const tidMatch = tinput.match(/\d{17,19}/);
  let member = null;
  if (tidMatch) {
    member = await interaction.guild.members.fetch(tidMatch[0]).catch(() => null);
  }
  if (!member) {
    await interaction.guild.members.fetch({ query: tinput.replace(/^@/, ''), limit: 1 }).catch(() => {});
    member = interaction.guild.members.cache.find(m =>
      m.user.username.toLowerCase() === tinput.replace(/^@/, '').toLowerCase() ||
      m.displayName.toLowerCase() === tinput.replace(/^@/, '').toLowerCase()
    ) || null;
  }
  if (!member) return interaction.reply({ content: `❌ Staff **${tinput}** não encontrado. Tente o @ ou mencione o usuário.`, ephemeral: true });
  if (!isStaff(member)) return interaction.reply({ content: '❌ Este usuário não é da staff.', ephemeral: true });

  const oldClaimer = data.claimedBy;
  data.claimedBy = member.id;

  await channel.permissionOverwrites.edit(member.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });

  await interaction.reply({ embeds: [new EmbedBuilder()
    .setTitle('🔄 Ticket Transferido')
    .setDescription(`De: ${oldClaimer ? `<@${oldClaimer}>` : 'ninguém'} → <@${member.id}>\nTransferido por: <@${interaction.user.id}>`)
    .setColor(config.colorWarn)] });
  logAction(interaction.guild, '🔄 Ticket transferido', `Canal: <#${channel.id}> — Para: <@${member.id}> — Por: <@${interaction.user.id}>`, config.colorWarn);
}

// =============================================
//           ADICIONAR NOTA INTERNA
// =============================================
async function addNote(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });

  const modal = new ModalBuilder().setCustomId('modal_note').setTitle('📝 Adicionar Nota Interna');
  modal.addComponents(new ActionRowBuilder().addComponents(
    new TextInputBuilder().setCustomId('note_input').setLabel('Escreva a nota (visível apenas para staff)').setPlaceholder('Ex: Cliente VIP, já comprou antes.').setStyle(TextInputStyle.Paragraph).setMaxLength(1000).setRequired(true)
  ));
  await interaction.showModal(modal);
}

async function handleNote(interaction) {
  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  const note = interaction.fields.getTextInputValue('note_input');
  data.notes.push({ author: interaction.user.tag, text: note, at: new Date().toLocaleString('pt-BR') });

  await interaction.reply({ content: '✅ Nota adicionada com sucesso!', ephemeral: true });

  await channel.send({ embeds: [new EmbedBuilder()
    .setTitle('📝 Nota Interna Staff')
    .setDescription(`> ${note}`)
    .setColor(config.colorWarn)
    .setFooter({ text: `${interaction.user.tag} • ${new Date().toLocaleString('pt-BR')}` })] });
}

// =============================================
//           GERAR TRANSCRIÇÃO HTML
// =============================================
function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

async function generateTranscript(interaction) {
  if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff.', ephemeral: true });
  await interaction.deferReply();

  const { data, ticketChannelId } = resolveTicket(interaction.channel.id);
  if (!data) return interaction.editReply({ content: '❌ Não é um ticket.' });
  const channel = interaction.guild.channels.cache.get(ticketChannelId) || interaction.channel;

  let allMessages = [];
  let lastId;
  while (true) {
    const batch = await channel.messages.fetch({ limit: 100, ...(lastId ? { before: lastId } : {}) });
    if (!batch.size) break;
    allMessages.push(...batch.values());
    lastId = batch.last()?.id;
    if (batch.size < 100) break;
  }
  allMessages = allMessages.reverse();

  const opt  = ticketOptions.find(o => o.value === data.type);
  const user = await client.users.fetch(data.userId).catch(() => null);

  const lines = allMessages.map(m => {
    const time    = m.createdAt.toLocaleString('pt-BR');
    const content = m.content ? `<span class="msg-content">${escapeHtml(m.content)}</span>` : '';
    const embeds  = m.embeds.length ? `<span class="embed-info">[${m.embeds.length} embed(s)]</span>` : '';
    return `<div class="message"><img class="avatar" src="${m.author.displayAvatarURL({ format:'png', size:32 })}" onerror="this.src='https://cdn.discordapp.com/embed/avatars/0.png'"/><div class="msg-body"><span class="author">${escapeHtml(m.author.tag)}</span><span class="timestamp">${time}</span>${content}${embeds}</div></div>`;
  }).join('');

  const notesHtml = data.notes.length
    ? data.notes.map(n => `<div class="note"><b>${escapeHtml(n.author)}</b> [${n.at}]:<br>${escapeHtml(n.text)}</div>`).join('')
    : '<i style="color:#888">Nenhuma nota.</i>';

  const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"/><title>Transcrição — ${escapeHtml(channel.name)}</title>
<style>*{box-sizing:border-box;margin:0;padding:0}body{background:#1e1f22;color:#dcddde;font-family:'Segoe UI',sans-serif;padding:20px}.header{display:flex;align-items:center;gap:14px;margin-bottom:20px;padding-bottom:14px;border-bottom:2px solid #FFD700}.header img{height:52px;border-radius:8px}h1{color:#FFD700;font-size:20px}.meta{color:#aaa;font-size:12px;margin-top:4px}.badge{background:#FFD700;color:#000;padding:1px 8px;border-radius:10px;font-size:11px;font-weight:700}.message{display:flex;gap:10px;padding:6px 8px;border-radius:6px;margin-bottom:2px}.message:hover{background:#2e2f34}.avatar{width:34px;height:34px;border-radius:50%;flex-shrink:0;margin-top:2px}.msg-body{display:flex;flex-direction:column;gap:2px}.author{color:#FFD700;font-weight:700;font-size:13px}.timestamp{color:#888;font-size:10px}.msg-content{font-size:13px;white-space:pre-wrap}.embed-info{font-size:11px;color:#888;font-style:italic}.notes-section{margin-top:24px;border-top:2px solid #FFD700;padding-top:12px}h2{color:#FFD700;margin-bottom:10px;font-size:15px}.note{background:#2b2d31;padding:10px;border-left:3px solid #FFD700;border-radius:4px;margin-bottom:6px;font-size:12px}</style>
</head><body>
<div class="header">${config.logoUrl ? `<img src="${config.logoUrl}" alt="logo"/>` : ''}<div><h1>⚡ Vortex Store — Transcrição</h1><p class="meta">Canal: <b>#${escapeHtml(channel.name)}</b> <span class="badge">${opt?.label??'N/A'}</span> | Usuário: <b>${escapeHtml(user?.tag??data.userId)}</b> | Aberto: <b>${data.createdAt.toLocaleString('pt-BR')}</b> | Gerado: <b>${new Date().toLocaleString('pt-BR')}</b> | <b>${allMessages.length}</b> msgs</p></div></div>
${lines}
<div class="notes-section"><h2>📝 Notas Internas</h2>${notesHtml}</div>
</body></html>`;

  const fs       = require('fs');
  const path     = require('path');
  const fileName = `transcricao-${channel.name}-${Date.now()}.html`;
  const filePath = path.join(__dirname, fileName);
  fs.writeFileSync(filePath, html, 'utf-8');

  await interaction.editReply({
    embeds: [new EmbedBuilder().setTitle('📄 Transcrição Gerada').setDescription(`Transcrição com **${allMessages.length}** mensagens pronta.\nAbra o arquivo HTML no navegador.`).setColor(config.colorPrimary).setFooter({ text: config.storeName, iconURL: config.logoUrl })],
    files: [{ attachment: filePath, name: fileName }],
  });

  setTimeout(() => fs.unlink(filePath, () => {}), 15000);
  logAction(interaction.guild, '📄 Transcrição', `Canal: <#${channel.id}> — Por: <@${interaction.user.id}> — ${allMessages.length} msgs`, config.colorPrimary);
}

// =============================================
//                   LOGS
// =============================================
async function logAction(guild, title, description, color) {
  if (!config.logChannelId) return;
  const ch = guild.channels.cache.get(config.logChannelId);
  if (!ch) return;
  ch.send({ embeds: [new EmbedBuilder().setTitle(title).setDescription(description).setColor(color).setTimestamp().setFooter({ text: 'Vortex Store Logs', iconURL: config.logoUrl })] }).catch(() => {});
}

// =============================================
//         COMANDO !setup
// =============================================
client.on(Events.MessageCreate, async message => {
  if (message.author.bot) return;
  if (message.content.toLowerCase() !== '!setup') return;
  if (!message.member.permissions.has(PermissionFlagsBits.Administrator))
    return message.reply('❌ Apenas administradores podem usar este comando.');
  await message.channel.send({ embeds: [buildPanelEmbed()], components: [buildPanelSelect()] });
  await message.delete().catch(() => {});
});

// =============================================
//       INTERACTION HANDLER COMPLETO
// =============================================
client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === 'ticket_select') return createTicket(interaction, interaction.values[0]);
    }

    if (interaction.isUserSelectMenu()) {
      if (interaction.customId === 'select_add_user') return handleAddUser(interaction);
    }

    if (interaction.isButton()) {
      const id = interaction.customId;
      if (id === 'ticket_claim')       return claimTicket(interaction);
      if (id === 'ticket_close')       return closeTicket(interaction);
      if (id === 'sp_open_panel') {
        if (!isStaff(interaction.member)) return interaction.reply({ content: '❌ Apenas staff pode acessar o painel.', ephemeral: true });
        const { data } = resolveTicket(interaction.channel.id);
        if (!data) return interaction.reply({ content: '❌ Não é um ticket.', ephemeral: true });
        const opt = ticketOptions.find(o => o.value === data.type);
        const panelEmbed = new EmbedBuilder()
          .setTitle('🛡️ Painel de Controle — Staff')
          .setColor(config.colorPrimary)
          .setThumbnail(config.logoUrl)
          .setDescription(
            `> 👤 Usuário: <@${data.userId}>\n` +
            `> 📋 Tipo: **${opt?.label ?? 'N/A'}** ${opt?.emoji ?? ''}\n` +
            `> 📅 Aberto: <t:${Math.floor(data.createdAt.getTime() / 1000)}:F>\n` +
            `> 👋 Assumido por: ${data.claimedBy ? `<@${data.claimedBy}>` : 'Ninguém ainda'}`
          )
          .setFooter({ text: '⚡ Vortex Store — Apenas Staff', iconURL: config.logoUrl });
        return interaction.reply({ embeds: [panelEmbed], components: buildStaffPanelRows(), ephemeral: true });
      }
      if (id === 'confirm_delete_yes') return doDeleteTicket(interaction);
      if (id === 'confirm_delete_no')  return interaction.update({ content: '❌ Ação cancelada.', embeds: [], components: [] });
      if (id === 'sp_claim')           return claimTicket(interaction);
      if (id === 'sp_close')           return closeTicket(interaction);
      if (id === 'sp_add_user')        return addUserToTicket(interaction);
      if (id === 'sp_create_call')     return createCall(interaction);
      if (id === 'sp_rename')          return renameTicket(interaction);
      if (id === 'sp_transfer')        return transferTicket(interaction);
      if (id === 'sp_add_note')        return addNote(interaction);
      if (id === 'sp_transcript')      return generateTranscript(interaction);
      if (id === 'sp_close_call')      return closeCall(interaction);
    }

    if (interaction.isModalSubmit()) {
      const id = interaction.customId;
      if (id === 'modal_rename')   return handleRename(interaction);
      if (id === 'modal_transfer') return handleTransfer(interaction);
      if (id === 'modal_note')     return handleNote(interaction);
    }
  } catch (err) {
    console.error('[ERRO]', err);
    const msg = { content: '❌ Ocorreu um erro interno. Tente novamente.', ephemeral: true };
    if (!interaction.replied && !interaction.deferred) interaction.reply(msg).catch(() => {});
    else interaction.followUp(msg).catch(() => {});
  }
});

// =============================================
//                READY
// =============================================
client.once(Events.ClientReady, () => {
  console.log(`✅ ${config.storeName} Bot online como ${client.user.tag}`);
  client.user.setPresence({ activities: [{ name: '⚡ Vortex Store | !setup', type: 3 }], status: 'online' });
});

client.login(config.token);