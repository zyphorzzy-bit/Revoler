
const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  PermissionsBitField,
  MessageFlags,
  ChannelType,
  ButtonBuilder,
  ButtonStyle,
  ActionRowBuilder,
  RoleSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder
} = require("discord.js");

const fs = require("fs");
const path = require("path");

// ======================================================
// CONFIGURAÇÕES
// ======================================================

const TOKEN = process.env.DISCORD_TOKEN;
const PREFIX = "a.";

const CONTROL_OWNERS = new Set([
  "1533306874513068093",
  "970016761124626452"
]);

const INVITE_PERMISSION =
  PermissionsBitField.Flags.CreateInstantInvite;

const ADMIN_PERMISSION =
  PermissionsBitField.Flags.Administrator;

// Emojis personalizados
const EMOJI = {
  desativado: "<a:desativado:1534611986539876463>",
  ativado: "<a:ativado:1534611985260609607>",
  avisos: "<:avisos:1539125781320433724>",
  perfil: "<:perfil:1540557352602705990>",
  suporte: "<:suporte:1539845832004870154>",
  link: "<:linkexterno:1539124690709385330>",
  loading: "<a:loanding:1534612861211377868>",
  esquerda: "<:setaladoe:1539124867113295898>",
  direita: "<:setaladod:1539124868727963651>",
  horario: "<:horrio:1534611997335883886>",
  gerenciar: "<:gerenciar:1540870215640809482>",
  regra: "<:rule:1539125787158908928>",
  seta: "<:seta:1539785898693234700>",
  setinha: "<:setinha:1539125798462685316>",
  mensagem: "<:sms:1539125782335455292>",
  fixo: "<:fixo:1541318082574684240>",
  editar: "<:edit:1534611988624310272>",
  config: "<:config:1534611990633250937>",
  protecao: "<:proteo:1539125790711480331>",
  banido: "<:banido:1539124695448952973>",
  apagado: "<:apagado:1539124689077665894>",
  arquivo: "<:arquivo:1539124693460713552>",
  amarelo: "<:amarelo:1540096480998596741>",
  verde: "<:verde:1540096479501357137>"
};

// ======================================================
// CLIENT
// ======================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildMembers
  ],
  partials: [
    Partials.Channel,
    Partials.GuildMember,
    Partials.User
  ]
});

// ======================================================
// BANCO JSON
// ======================================================

const DATA_PATH = path.join(__dirname, "data.json");
const TEMP_PATH = path.join(__dirname, "data.json.tmp");

let database = {
  version: 3,
  guilds: {}
};

let saveQueue = Promise.resolve();

function loadDatabase() {
  try {
    if (!fs.existsSync(DATA_PATH)) {
      fs.writeFileSync(
        DATA_PATH,
        JSON.stringify(database, null, 2)
      );
      return;
    }

    const raw = JSON.parse(
      fs.readFileSync(DATA_PATH, "utf8")
    );

    database = {
      version: 3,
      guilds: raw.guilds || {}
    };

    for (const guildData of Object.values(database.guilds)) {
      guildData.enabled ??= false;
      guildData.allowedRoleIds ??= [];
      guildData.logChannelId ??= null;
      guildData.backups ??= {};
    }
  } catch (error) {
    console.error("Erro ao carregar data.json:", error);
  }
}

function saveDatabase() {
  const snapshot = JSON.stringify(database, null, 2);

  saveQueue = saveQueue
    .then(async () => {
      await fs.promises.writeFile(TEMP_PATH, snapshot);
      await fs.promises.rename(TEMP_PATH, DATA_PATH);
    })
    .catch(error => {
      console.error("Erro ao salvar banco:", error);
    });

  return saveQueue;
}

function getGuildData(guildId) {
  if (!database.guilds[guildId]) {
    database.guilds[guildId] = {
      enabled: false,
      allowedRoleIds: [],
      logChannelId: null,
      backups: {}
    };
  }

  const data = database.guilds[guildId];

  data.enabled ??= false;
  data.allowedRoleIds ??= [];
  data.logChannelId ??= null;
  data.backups ??= {};

  return data;
}

loadDatabase();

// ======================================================
// UTILITÁRIOS
// ======================================================

function isControlOwner(userId) {
  return CONTROL_OWNERS.has(userId);
}

function getInviteState(overwrite) {
  if (!overwrite) return null;

  if (overwrite.allow.has(INVITE_PERMISSION)) {
    return true;
  }

  if (overwrite.deny.has(INVITE_PERMISSION)) {
    return false;
  }

  return null;
}

function isSameState(a, b) {
  return a === b;
}

function getRoleMentions(guild, roleIds) {
  const roles = roleIds
    .map(id => guild.roles.cache.get(id))
    .filter(Boolean);

  if (!roles.length) return "Nenhum cargo autorizado.";

  return roles.map(role => role.toString()).join(", ");
}

function getLogChannel(guild, data) {
  if (!data.logChannelId) return null;

  const channel = guild.channels.cache.get(data.logChannelId);

  if (!channel || !channel.isTextBased()) return null;

  return channel;
}

async function sendLog(guild, data, content) {
  const channel = getLogChannel(guild, data);

  if (!channel) return;

  try {
    const container = new ContainerBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(content)
      );

    await channel.send({
      components: [container],
      flags: MessageFlags.IsComponentsV2
    });
  } catch (error) {
    console.error(
      `Não foi possível enviar log em ${guild.name}:`,
      error.message
    );
  }
}

// ======================================================
// LOGS
// ======================================================

async function logInvite(guild, data, details) {
  const {
    authorized,
    username,
    userId,
    code,
    action,
    reason
  } = details;

  const status = authorized
    ? `${EMOJI.ativado} CONVITE AUTORIZADO`
    : `${EMOJI.banido} CONVITE NÃO AUTORIZADO`;

  const content = [
    "## " + EMOJI.arquivo + " Registro de convite",
    "",
    `**Status:** ${status}`,
    `**Usuário:** ${username || "Não identificado"}`,
    `**ID:** \`${userId || "Desconhecido"}\``,
    `**Código:** \`${code || "Indisponível"}\``,
    `**Ação:** ${action}`,
    `**Motivo:** ${reason || "Não informado"}`,
    "",
    `${EMOJI.horario} <t:${Math.floor(Date.now() / 1000)}:F>`
  ].join("\n");

  await sendLog(guild, data, content);
}

// ======================================================
// BACKUP DE PERMISSÕES
// ======================================================

async function changeInvitePermission(
  channel,
  targetId,
  desiredState,
  reason
) {
  const guildData = getGuildData(channel.guild.id);

  const currentOverwrite =
    channel.permissionOverwrites.cache.get(targetId);

  const currentState = getInviteState(currentOverwrite);

  const backupKey = `${channel.id}:${targetId}`;

  let backup = guildData.backups[backupKey];

  if (currentState === desiredState) {
    if (backup) {
      backup.applied = desiredState;
      await saveDatabase();
    }

    return false;
  }

  if (!backup) {
    backup = {
      channelId: channel.id,
      targetId,
      original: currentState,
      applied: desiredState
    };

    guildData.backups[backupKey] = backup;
  } else {
    backup.applied = desiredState;
  }

  // Salva o backup antes de modificar a permissão.
  await saveDatabase();

  await channel.permissionOverwrites.edit(
    targetId,
    {
      CreateInstantInvite: desiredState
    },
    {
      reason
    }
  );

  backup.applied = desiredState;

  await saveDatabase();

  return true;
}

// ======================================================
// PROTEÇÃO DE UM CANAL
// ======================================================

async function protectChannel(channel) {
  if (!channel || !channel.permissionOverwrites) return;

  if (channel.isThread?.()) return;

  const guild = channel.guild;
  const data = getGuildData(guild.id);

  if (!data.enabled) return;

  // Canais sincronizados herdam a proteção da categoria.
  if (channel.parentId && channel.permissionsLocked) {
    return;
  }

  const authorizedRoles = new Set(
    data.allowedRoleIds.filter(id => guild.roles.cache.has(id))
  );

  const reason = "Sistema Anti-Convite";

  // Bloqueia @everyone.
  await changeInvitePermission(
    channel,
    guild.id,
    false,
    reason
  );

  // Libera somente os cargos autorizados.
  for (const roleId of authorizedRoles) {
    await changeInvitePermission(
      channel,
      roleId,
      true,
      reason
    );
  }

  // Corrige cargos que já tinham permissão explícita.
  const roleOverwrites = [
    ...channel.permissionOverwrites.cache.values()
  ].filter(overwrite => overwrite.type === 0);

  for (const overwrite of roleOverwrites) {
    if (overwrite.id === guild.id) continue;
    if (authorizedRoles.has(overwrite.id)) continue;

    const state = getInviteState(overwrite);

    if (state === true) {
      await changeInvitePermission(
        channel,
        overwrite.id,
        false,
        reason
      );
    }
  }

  // Remove permissões individuais que poderiam liberar convites.
  // Assim, a regra dos cargos autorizados prevalece.
  const memberOverwrites = [
    ...channel.permissionOverwrites.cache.values()
  ].filter(overwrite => overwrite.type === 1);

  for (const overwrite of memberOverwrites) {
    const state = getInviteState(overwrite);

    if (state !== null) {
      await changeInvitePermission(
        channel,
        overwrite.id,
        null,
        reason
      );
    }
  }
}

// ======================================================
// PROTEÇÃO DE TODOS OS CANAIS
// ======================================================

async function applyProtection(guild) {
  const data = getGuildData(guild.id);

  const channels = await guild.channels.fetch();

  let protectedCount = 0;
  let errors = [];

  for (const channel of channels.values()) {
    if (!channel || !channel.permissionOverwrites) continue;
    if (channel.isThread?.()) continue;

    try {
      await protectChannel(channel);
      protectedCount++;
    } catch (error) {
      errors.push({
        channel: channel.name,
        message: error.message
      });

      console.error(
        `Erro protegendo ${channel.name}:`,
        error
      );
    }
  }

  return {
    protectedCount,
    errors
  };
}

// ======================================================
// RESTAURAÇÃO SEGURA
// ======================================================

async function restoreProtection(guild) {
  const data = getGuildData(guild.id);

  const entries = Object.entries(data.backups);

  let restored = 0;
  let skipped = 0;
  let failed = 0;

  for (const [key, backup] of entries) {
    try {
      const channel = await guild.channels.fetch(
        backup.channelId
      ).catch(() => null);

      if (!channel || !channel.permissionOverwrites) {
        delete data.backups[key];
        continue;
      }

      const currentOverwrite =
        channel.permissionOverwrites.cache.get(
          backup.targetId
        );

      const currentState = getInviteState(currentOverwrite);

      // Não sobrescreve uma alteração manual feita depois.
      if (!isSameState(currentState, backup.applied)) {
        delete data.backups[key];
        skipped++;
        continue;
      }

      await channel.permissionOverwrites.edit(
        backup.targetId,
        {
          CreateInstantInvite: backup.original
        },
        {
          reason: "Desativação do Sistema Anti-Convite"
        }
      );

      delete data.backups[key];
      restored++;
    } catch (error) {
      // Mantém o backup para uma nova tentativa.
      failed++;

      console.error(
        "Erro restaurando permissão:",
        error.message
      );
    }

    await saveDatabase();
  }

  await saveDatabase();

  return {
    restored,
    skipped,
    failed
  };
}

// ======================================================
// PAINEL COMPONENTS V2
// ======================================================

function buildPanel(guild, data) {
  const status = data.enabled
    ? `${EMOJI.ativado} **ATIVADO**`
    : `${EMOJI.desativado} **DESATIVADO**`;

  const roles = getRoleMentions(
    guild,
    data.allowedRoleIds
  );

  const logChannel = data.logChannelId
    ? `<#${data.logChannelId}>`
    : "Não configurado.";

  const container = new ContainerBuilder()
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        [
          "# " + EMOJI.protecao + " Sistema Anti-Convite",
          "",
          "Gerencie a proteção de convites deste servidor.",
          "",
          `**Estado:** ${status}`,
          `**Cargos autorizados:** ${roles}`,
          `**Canal de logs:** ${logChannel}`,
          "",
          `${EMOJI.regra} Somente os cargos selecionados poderão criar convites normalmente.`,
          "",
          `${EMOJI.avisos} Administradores e o dono do servidor podem ignorar as permissões dos canais.`
        ].join("\n")
      )
    )
    .addSeparatorComponents(
      new SeparatorBuilder()
    )
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "### " + EMOJI.gerenciar + " Gerenciamento"
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("anti_on")
          .setLabel("Ativar proteção")
          .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
          .setCustomId("anti_off")
          .setLabel("Desativar proteção")
          .setStyle(ButtonStyle.Secondary),

        new ButtonBuilder()
          .setCustomId("anti_refresh")
          .setLabel("Atualizar")
          .setStyle(ButtonStyle.Secondary)
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new RoleSelectMenuBuilder()
          .setCustomId("anti_roles")
          .setPlaceholder("Selecionar cargos autorizados")
          .setMinValues(0)
          .setMaxValues(25)
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId("anti_logs")
          .setPlaceholder("Selecionar canal de logs")
          .setChannelTypes(
            ChannelType.GuildText,
            ChannelType.GuildAnnouncement
          )
          .setMinValues(1)
          .setMaxValues(1)
      )
    );

  return container;
}

// ======================================================
// ATIVAÇÃO
// ======================================================

async function activateProtection(guild) {
  const data = getGuildData(guild.id);

  data.enabled = true;
  await saveDatabase();

  const result = await applyProtection(guild);

  if (result.errors.length > 0) {
    // Tenta desfazer alterações parciais sem perder backups.
    data.enabled = false;
    await saveDatabase();

    const rollback = await restoreProtection(guild);

    throw new Error(
      `Falha em ${result.errors.length} canal(is). ` +
      `Restauração: ${rollback.restored} concluída(s), ` +
      `${rollback.failed} pendente(s).`
    );
  }

  return result;
}

// ======================================================
// DESATIVAÇÃO
// ======================================================

async function deactivateProtection(guild) {
  const data = getGuildData(guild.id);

  data.enabled = false;
  await saveDatabase();

  return await restoreProtection(guild);
}

// ======================================================
// VERIFICAÇÃO DE USUÁRIO AUTORIZADO
// ======================================================

async function isInviteAuthorized(guild, userId, member) {
  if (!userId) return false;

  if (CONTROL_OWNERS.has(userId)) return true;

  if (!member) {
    member = await guild.members.fetch(userId).catch(() => null);
  }

  if (!member) return false;

  // Administradores ignoram as permissões de canais.
  if (member.permissions.has(ADMIN_PERMISSION)) {
    return true;
  }

  const data = getGuildData(guild.id);

  return member.roles.cache.some(role =>
    data.allowedRoleIds.includes(role.id)
  );
}

// ======================================================
// EVENTO DE CRIAÇÃO DE CONVITE
// ======================================================

client.on(Events.InviteCreate, async invite => {
  try {
    const guild = invite.guild;

    if (!guild) return;

    const data = getGuildData(guild.id);

    if (!data.enabled) return;

    const inviterId = invite.inviterId || invite.inviter?.id;

    const member = inviterId
      ? await guild.members.fetch(inviterId).catch(() => null)
      : null;

    const authorized = await isInviteAuthorized(
      guild,
      inviterId,
      member
    );

    const username =
      member?.user?.tag ||
      invite.inviter?.tag ||
      "Não identificado";

    if (authorized) {
      await logInvite(guild, data, {
        authorized: true,
        username,
        userId: inviterId,
        code: invite.code,
        action: "Convite mantido.",
        reason: "Usuário autorizado."
      });

      return;
    }

    let action = "Não foi possível confirmar a revogação.";

    try {
      await invite.delete(
        "Convite criado por usuário não autorizado"
      );

      action = "Convite revogado automaticamente.";
    } catch (error) {
      console.error(
        "Erro ao revogar convite:",
        error.message
      );

      action = `Falha ao revogar: ${error.message}`;
    }

    await logInvite(guild, data, {
      authorized: false,
      username,
      userId: inviterId,
      code: invite.code,
      action,
      reason: "O usuário não possui cargo autorizado."
    });

  } catch (error) {
    console.error("Erro no sistema de convites:", error);
  }
});

// ======================================================
// NOVOS CANAIS
// ======================================================

client.on(Events.ChannelCreate, async channel => {
  try {
    if (!channel.guild) return;

    const data = getGuildData(channel.guild.id);

    if (!data.enabled) return;

    await protectChannel(channel);

    await sendLog(
      channel.guild,
      data,
      [
        "## " + EMOJI.protecao + " Novo canal protegido",
        "",
        `**Canal:** ${channel}`,
        `**Nome:** ${channel.name}`,
        "",
        `${EMOJI.ativado} A proteção anti-convite foi aplicada.`
      ].join("\n")
    );
  } catch (error) {
    console.error("Erro protegendo novo canal:", error);
  }
});

// ======================================================
// COMANDO a.painel
// ======================================================

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;

  if (message.content.trim().toLowerCase() !== "a.painel") {
    return;
  }

  if (!isControlOwner(message.author.id)) {
    return message.reply({
      content: `${EMOJI.banido} Você não tem autorização para usar este painel.`
    });
  }

  const data = getGuildData(message.guild.id);

  try {
    await message.reply({
      components: [
        buildPanel(message.guild, data)
      ],
      flags: MessageFlags.IsComponentsV2
    });
  } catch (error) {
    console.error("Erro abrindo painel:", error);

    await message.reply(
      "Não consegui abrir o painel. Verifique minhas permissões."
    );
  }
});

// ======================================================
// INTERAÇÕES
// ======================================================

client.on(Events.InteractionCreate, async interaction => {
  if (
    !interaction.isButton() &&
    !interaction.isRoleSelectMenu() &&
    !interaction.isChannelSelectMenu()
  ) {
    return;
  }

  if (!interaction.guild) return;

  if (!isControlOwner(interaction.user.id)) {
    return interaction.reply({
      content: `${EMOJI.banido} Você não tem autorização para controlar este painel.`,
      ephemeral: true
    });
  }

  const guild = interaction.guild;
  const data = getGuildData(guild.id);

  try {
    // ATIVAR
    if (interaction.customId === "anti_on") {
      await interaction.deferUpdate();

      const result = await activateProtection(guild);

      await interaction.editReply({
        components: [
          buildPanel(guild, data)
        ]
      });

      await sendLog(guild, data, [
        "## " + EMOJI.ativado + " Proteção ativada",
        "",
        `**Responsável:** ${interaction.user}`,
        `**Canais processados:** ${result.protectedCount}`,
        `**Erros:** ${result.errors.length}`,
        "",
        "A proteção anti-convite está ativa."
      ].join("\n"));

      return;
    }

    // DESATIVAR
    if (interaction.customId === "anti_off") {
      await interaction.deferUpdate();

      const result = await deactivateProtection(guild);

      await interaction.editReply({
        components: [
          buildPanel(guild, data)
        ]
      });

      await sendLog(guild, data, [
        "## " + EMOJI.desativado + " Proteção desativada",
        "",
        `**Responsável:** ${interaction.user}`,
        `**Permissões restauradas:** ${result.restored}`,
        `**Alterações manuais preservadas:** ${result.skipped}`,
        `**Restaurações pendentes:** ${result.failed}`
      ].join("\n"));

      return;
    }

    // ATUALIZAR
    if (interaction.customId === "anti_refresh") {
      await interaction.deferUpdate();

      if (data.enabled) {
        await applyProtection(guild);
      }

      await interaction.editReply({
        components: [
          buildPanel(guild, data)
        ]
      });

      return;
    }

    // SELEÇÃO DE CARGOS
    if (interaction.customId === "anti_roles") {
      await interaction.deferUpdate();

      data.allowedRoleIds = interaction.values
        .filter(id => id !== guild.id)
        .filter(id => guild.roles.cache.has(id));

      await saveDatabase();

      if (data.enabled) {
        const result = await applyProtection(guild);

        if (result.errors.length) {
          await sendLog(guild, data, [
            "## " + EMOJI.avisos + " Erro ao atualizar cargos",
            "",
            `**Erros encontrados:** ${result.errors.length}`,
            "Confira as permissões do bot nos canais."
          ].join("\n"));
        }
      }

      await interaction.editReply({
        components: [
          buildPanel(guild, data)
        ]
      });

      await sendLog(guild, data, [
        "## " + EMOJI.editar + " Cargos autorizados atualizados",
        "",
        `**Responsável:** ${interaction.user}`,
        `**Cargos:** ${getRoleMentions(guild, data.allowedRoleIds)}`
      ].join("\n"));

      return;
    }

    // SELEÇÃO DO CANAL DE LOGS
    if (interaction.customId === "anti_logs") {
      await interaction.deferUpdate();

      const channelId = interaction.values[0];

      const selectedChannel = guild.channels.cache.get(channelId);

      if (
        !selectedChannel ||
        !selectedChannel.isTextBased()
      ) {
        await sendLog(guild, data,
          `${EMOJI.avisos} O canal selecionado não é válido.`
        );
        return;
      }

      data.logChannelId = channelId;

      await saveDatabase();

      await interaction.editReply({
        components: [
          buildPanel(guild, data)
        ]
      });

      await sendLog(guild, data, [
        "## " + EMOJI.ativado + " Canal de logs configurado",
        "",
        `**Responsável:** ${interaction.user}`,
        `**Canal:** ${selectedChannel}`
      ].join("\n"));

      return;
    }

  } catch (error) {
    console.error("Erro em interação:", error);

    const message = `${EMOJI.avisos} Ocorreu um erro: ${error.message}`;

    if (interaction.deferred || interaction.replied) {
      await interaction.followUp({
        content: message,
        ephemeral: true
      }).catch(() => {});
    } else {
      await interaction.reply({
        content: message,
        ephemeral: true
      }).catch(() => {});
    }
  }
});

// ======================================================
// INICIALIZAÇÃO
// ======================================================

client.once(Events.ClientReady, async readyClient => {
  console.log("----------------------------------");
  console.log(`Bot conectado: ${readyClient.user.tag}`);
  console.log(`Servidores: ${readyClient.guilds.cache.size}`);
  console.log("----------------------------------");

  for (const guild of readyClient.guilds.cache.values()) {
    const data = getGuildData(guild.id);

    if (!data.enabled) continue;

    try {
      const result = await applyProtection(guild);

      console.log(
        `[ANTI-CONVITE] ${guild.name}: ` +
        `${result.protectedCount} canais processados; ` +
        `${result.errors.length} erros.`
      );
    } catch (error) {
      console.error(
        `Erro ao reaplicar proteção em ${guild.name}:`,
        error
      );
    }
  }
});

client.on("error", error => {
  console.error("Erro do Discord:", error);
});

process.on("unhandledRejection", error => {
  console.error("Promise rejeitada:", error);
});

// ======================================================
// LOGIN
// ======================================================

if (!TOKEN) {
  console.error(
    "ERRO: configure DISCORD_TOKEN nas variáveis da hospedagem."
  );
  process.exit(1);
}

client.login(TOKEN);
