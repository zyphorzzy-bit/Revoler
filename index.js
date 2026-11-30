
const {
  Client,
  GatewayIntentBits,
  Partials,
  Events,
  PermissionFlagsBits,
  MessageFlags,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  RoleSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  ChannelType
} = require("discord.js");

const fs = require("fs");
const path = require("path");

// ==================================================
// CONFIGURAÇÃO GERAL
// ==================================================

const TOKEN = process.env.DISCORD_TOKEN;
const PREFIX = "a.";

const OWNERS = [
  "1533306874513068093",
  "970016761124626452"
];

const DATA_PATH = path.join(__dirname, "data.json");

// ==================================================
// EMOJIS PERSONALIZADOS
// ==================================================

const EMOJI = {
  desativado: {
    id: "1534611986539876463",
    name: "desativado",
    animated: true
  },

  ativado: {
    id: "1534611985260609607",
    name: "ativado",
    animated: true
  },

  avisos: "<:avisos:1539125781320433724>",
  perfil: "<:perfil:1540557352602705990>",
  suporte: "<:suporte:1539845832004870154>",
  linkexterno: "<:linkexterno:1539124690709385330>",

  loading: {
    id: "1534612861211377868",
    name: "loanding",
    animated: true
  },

  setaladoe: "<:setaladoe:1539124867113295898>",
  setaladod: "<:setaladod:1539124868727963651>",
  horario: "<:horrio:1534611997335883886>",
  gerenciar: "<:gerenciar:1540870215640809482>",
  rule: "<:rule:1539125787158908928>",
  seta: "<:seta:1539785898693234700>",
  setinha: "<:setinha:1539125798462685316>",
  sms: "<:sms:1539125782335455292>",
  fixo: "<:fixo:1541318082574684240>",
  edit: "<:edit:1534611988624310272>",
  config: "<:config:1534611990633250937>",
  protecao: "<:proteo:1539125790711480331>",
  banido: "<:banido:1539124695448952973>",
  apagado: "<:apagado:1539124689077665894>",
  arquivo: "<:arquivo:1539124693460713552>",
  amarelo: "<:amarelo:1540096480998596741>",
  verde: "<:verde:1540096479501357137>"
};

// ==================================================
// VALIDAÇÃO
// ==================================================

if (!TOKEN) {
  console.error("ERRO: DISCORD_TOKEN não configurado.");
  process.exit(1);
}

function isOwner(userId) {
  return OWNERS.includes(userId);
}

// ==================================================
// CLIENT DISCORD
// ==================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildInvites
  ],
  partials: [
    Partials.Channel
  ]
});

// ==================================================
// BANCO DE DADOS
// ==================================================

function createDefaultDatabase() {
  return {
    version: 2,
    guilds: {}
  };
}

function loadDatabase() {
  try {
    if (!fs.existsSync(DATA_PATH)) {
      fs.writeFileSync(
        DATA_PATH,
        JSON.stringify(createDefaultDatabase(), null, 2)
      );
    }

    const parsed = JSON.parse(
      fs.readFileSync(DATA_PATH, "utf8")
    );

    if (!parsed.guilds) {
      parsed.guilds = {};
    }

    return parsed;

  } catch (error) {
    console.error("Erro carregando data.json:", error);
    return createDefaultDatabase();
  }
}

let database = loadDatabase();

let saveQueue = Promise.resolve();

function saveDatabase() {
  const snapshot = JSON.stringify(database, null, 2);

  saveQueue = saveQueue
    .then(async () => {
      const temporaryFile = DATA_PATH + ".tmp";

      await fs.promises.writeFile(
        temporaryFile,
        snapshot,
        "utf8"
      );

      await fs.promises.rename(
        temporaryFile,
        DATA_PATH
      );
    })
    .catch(error => {
      console.error("Erro salvando database:", error);
    });

  return saveQueue;
}

function getGuildData(guildId) {
  if (!database.guilds[guildId]) {
    database.guilds[guildId] = {
      enabled: false,
      authorizedRoleIds: [],
      logChannelId: null,
      permissionBackups: {},
      lastError: null
    };

    saveDatabase();
  }

  const data = database.guilds[guildId];

  data.authorizedRoleIds ||= [];
  data.permissionBackups ||= {};

  return data;
}

// ==================================================
// PERMISSÕES DO BOT
// ==================================================

function hasBotPermission(guild, permission) {
  const botMember = guild.members.me;

  return Boolean(
    botMember &&
    botMember.permissions.has(permission)
  );
}

// ==================================================
// PAINEL COMPONENTS V2
// ==================================================

function createPanel(data) {
  const status = data.enabled
    ? `${EMOJI.ativado.id ? "<a:ativado:1534611985260609607>" : ""} ATIVADO`
    : `${"<a:desativado:1534611986539876463>"} DESATIVADO`;

  const roles = data.authorizedRoleIds.length
    ? data.authorizedRoleIds
        .map(id => `<@&${id}>`)
        .join("\n")
    : "Nenhum cargo autorizado.";

  const logChannel = data.logChannelId
    ? `<#${data.logChannelId}>`
    : "Não configurado.";

  const container = new ContainerBuilder()
    .setAccentColor(data.enabled ? 0x777777 : 0x444444)

    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        [
          "# <:proteo:1539125790711480331> ZYPhor • ANTI-INVITE",
          "Sistema de proteção contra criação de convites.",
          "",
          `**STATUS:** ${status}`,
          "",
          "## <:gerenciar:1540870215640809482> INFORMAÇÕES",
          "",
          `<:perfil:1540557352602705990> **Cargos autorizados:** ${data.authorizedRoleIds.length}`,
          `<:sms:1539125782335455292> **Canal de logs:** ${logChannel}`,
          "",
          "---",
          "## <:config:1534611990633250937> CONFIGURAÇÕES",
          "",
          "### <:rule:1539125787158908928> CARGOS AUTORIZADOS",
          roles,
          "",
          "### <:avisos:1539125781320433724> REGISTRO",
          "O sistema monitora convites criados e revoga os não autorizados.",
          "",
          data.lastError
            ? `<:amarelo:1540096480998596741> **Aviso:** ${data.lastError}`
            : "<:verde:1540096479501357137> Nenhum erro registrado.",
          "",
          "### <:horrio:1534611997335883886> ÚLTIMA ATUALIZAÇÃO",
          `<t:${Math.floor(Date.now() / 1000)}:F>`,
          "",
          "**CONTROLADORES**",
          OWNERS.map(id => `<@${id}>`).join(" • ")
        ].join("\n")
      )
    )

    .addSeparatorComponents(
      new SeparatorBuilder()
        .setDivider(true)
        .setSpacing(SeparatorSpacingSize.Large)
    )

    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("anti_on")
          .setLabel("Ativar")
          .setEmoji(EMOJI.ativado)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(data.enabled),

        new ButtonBuilder()
          .setCustomId("anti_off")
          .setLabel("Desativar")
          .setEmoji(EMOJI.desativado)
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(!data.enabled),

        new ButtonBuilder()
          .setCustomId("anti_refresh")
          .setLabel("Atualizar")
          .setEmoji(EMOJI.edit)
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

// ==================================================
// SISTEMA DE LOGS
// ==================================================

async function sendLog(guild, title, description) {
  const data = getGuildData(guild.id);

  if (!data.logChannelId) return;

  const channel = await guild.channels
    .fetch(data.logChannelId)
    .catch(() => null);

  if (!channel || !channel.isTextBased()) return;

  const container = new ContainerBuilder()
    .setAccentColor(0x555555)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        [
          `# <:avisos:1539125781320433724> ${title}`,
          "",
          description,
          "",
          `<:perfil:1540557352602705990> **Servidor:** ${guild.name}`,
          `<:horrio:1534611997335883886> **Data:** <t:${Math.floor(Date.now() / 1000)}:F>`
        ].join("\n")
      )
    );

  await channel.send({
    components: [container],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: {
      parse: []
    }
  }).catch(error => {
    console.error("Erro enviando log:", error);
  });
}

// ==================================================
// BACKUP DE PERMISSÕES
// ==================================================

function savePermissionBackup(data, channel, targetId) {
  data.permissionBackups[channel.id] ||= {};

  const backups = data.permissionBackups[channel.id];

  if (backups[targetId]) return;

  const overwrite =
    channel.permissionOverwrites.cache.get(targetId);

  const permission = PermissionFlagsBits.CreateInstantInvite;

  backups[targetId] = {
    existed: Boolean(overwrite),
    allow: Boolean(overwrite?.allow.has(permission)),
    deny: Boolean(overwrite?.deny.has(permission))
  };
}

// ==================================================
// APLICAR PROTEÇÃO EM UM CANAL
// ==================================================

async function protectChannel(guild, channel, data) {
  if (!channel.permissionOverwrites) return;

  if (!hasBotPermission(guild, PermissionFlagsBits.ManageChannels)) {
    throw new Error("Permissão Gerenciar Canais não encontrada.");
  }

  // Guarda as permissões originais de todos os overwrites.
  const targets = new Set([
    guild.id,
    ...channel.permissionOverwrites.cache.keys()
  ]);

  for (const targetId of targets) {
    savePermissionBackup(data, channel, targetId);
  }

  await saveDatabase();

  // Bloqueia criação de convites nos overwrites existentes.
  for (const targetId of targets) {
    await channel.permissionOverwrites.edit(
      targetId,
      {
        CreateInstantInvite: false
      },
      "ZYPhor Anti-Invite: bloqueio de convites"
    );
  }

  // Libera somente os cargos configurados.
  for (const roleId of data.authorizedRoleIds) {
    const role = await guild.roles
      .fetch(roleId)
      .catch(() => null);

    if (!role || role.id === guild.id || role.managed) {
      continue;
    }

    await channel.permissionOverwrites.edit(
      role,
      {
        CreateInstantInvite: true
      },
      "ZYPhor Anti-Invite: cargo autorizado"
    );
  }

  await saveDatabase();
}

// ==================================================
// ATIVAR PROTEÇÃO NO SERVIDOR
// ==================================================

async function applyProtection(guild, data) {
  if (!hasBotPermission(guild, PermissionFlagsBits.ManageChannels)) {
    throw new Error("O bot precisa de Gerenciar Canais.");
  }

  const channels = await guild.channels.fetch();

  for (const channel of channels.values()) {
    if (!channel || !channel.permissionOverwrites) continue;

    await protectChannel(guild, channel, data);
  }

  data.lastError = null;

  await saveDatabase();
}

// ==================================================
// RESTAURAR PERMISSÕES ORIGINAIS
// ==================================================

async function restoreProtection(guild, data) {
  if (!hasBotPermission(guild, PermissionFlagsBits.ManageChannels)) {
    throw new Error("O bot precisa de Gerenciar Canais para restaurar.");
  }

  for (const [channelId, targets] of Object.entries(
    data.permissionBackups
  )) {
    const channel = await guild.channels
      .fetch(channelId)
      .catch(() => null);

    if (!channel?.permissionOverwrites) continue;

    for (const [targetId, backup] of Object.entries(targets)) {
      try {
        const permission = backup.existed
          ? backup.allow
            ? true
            : backup.deny
              ? false
              : null
          : null;

        await channel.permissionOverwrites.edit(
          targetId,
          {
            CreateInstantInvite: permission
          },
          "ZYPhor Anti-Invite: restauração de permissões"
        );

      } catch (error) {
        console.error(
          `Erro restaurando ${channelId}/${targetId}:`,
          error.message
        );
      }
    }
  }

  data.permissionBackups = {};

  await saveDatabase();
}

// ==================================================
// COMANDO A.PAINEL
// ==================================================

client.on(Events.MessageCreate, async message => {
  if (!message.guild || message.author.bot) return;

  if (message.content.trim().toLowerCase() !== "a.painel") {
    return;
  }

  // Somente os dois IDs podem usar o comando.
  if (!isOwner(message.author.id)) {
    return message.reply({
      content: "Você não tem autorização para utilizar este painel."
    });
  }

  const data = getGuildData(message.guild.id);

  await message.channel.send({
    components: [createPanel(data)],
    flags: MessageFlags.IsComponentsV2,
    allowedMentions: {
      parse: []
    }
  });
});

// ==================================================
// INTERAÇÕES DO PAINEL
// ==================================================

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isMessageComponent()) return;
  if (!interaction.guild) return;

  const validIds = [
    "anti_on",
    "anti_off",
    "anti_refresh",
    "anti_roles",
    "anti_logs"
  ];

  if (!validIds.includes(interaction.customId)) return;

  // Somente os dois IDs controlam o painel.
  if (!isOwner(interaction.user.id)) {
    return interaction.reply({
      content: "Você não tem autorização para controlar o Anti-Invite.",
      flags: MessageFlags.Ephemeral
    });
  }

  const data = getGuildData(interaction.guild.id);

  try {
    // ----------------------------------------------
    // ATIVAR
    // ----------------------------------------------

    if (interaction.customId === "anti_on") {
      await interaction.deferUpdate();

      if (!data.authorizedRoleIds.length) {
        data.lastError = "Selecione pelo menos um cargo autorizado.";
        await saveDatabase();

        return interaction.editReply({
          components: [createPanel(data)]
        });
      }

      if (!data.logChannelId) {
        data.lastError = "Configure o canal de logs.";
        await saveDatabase();

        return interaction.editReply({
          components: [createPanel(data)]
        });
      }

      await applyProtection(interaction.guild, data);

      data.enabled = true;
      data.lastError = null;

      await saveDatabase();

      await sendLog(
        interaction.guild,
        "ANTI-INVITE ATIVADO",
        `Sistema ativado por <@${interaction.user.id}>.`
      );

      return interaction.editReply({
        components: [createPanel(data)]
      });
    }

    // ----------------------------------------------
    // DESATIVAR
    // ----------------------------------------------

    if (interaction.customId === "anti_off") {
      await interaction.deferUpdate();

      await restoreProtection(interaction.guild, data);

      data.enabled = false;
      data.lastError = null;

      await saveDatabase();

      await sendLog(
        interaction.guild,
        "ANTI-INVITE DESATIVADO",
        `Sistema desativado por <@${interaction.user.id}>.`
      );

      return interaction.editReply({
        components: [createPanel(data)]
      });
    }

    // ----------------------------------------------
    // ATUALIZAR
    // ----------------------------------------------

    if (interaction.customId === "anti_refresh") {
      return interaction.update({
        components: [createPanel(data)]
      });
    }

    // ----------------------------------------------
    // CARGOS AUTORIZADOS
    // ----------------------------------------------

    if (interaction.customId === "anti_roles") {
      await interaction.deferUpdate();

      const selectedRoles = interaction.values.filter(roleId => {
        const role = interaction.guild.roles.cache.get(roleId);

        return Boolean(
          role &&
          role.id !== interaction.guild.id &&
          !role.managed
        );
      });

      const wasEnabled = data.enabled;

      if (wasEnabled) {
        await restoreProtection(interaction.guild, data);
      }

      data.authorizedRoleIds = selectedRoles;

      await saveDatabase();

      if (wasEnabled) {
        try {
          await applyProtection(interaction.guild, data);
        } catch (error) {
          await restoreProtection(interaction.guild, data);

          data.enabled = false;
          data.lastError = error.message;

          await saveDatabase();
        }
      }

      return interaction.editReply({
        components: [createPanel(data)]
      });
    }

    // ----------------------------------------------
    // CANAL DE LOGS
    // ----------------------------------------------

    if (interaction.customId === "anti_logs") {
      const channelId = interaction.values[0];

      const channel = await interaction.guild.channels
        .fetch(channelId)
        .catch(() => null);

      if (!channel || !channel.isTextBased()) {
        return interaction.reply({
          content: "Canal inválido.",
          flags: MessageFlags.Ephemeral
        });
      }

      const botMember = interaction.guild.members.me;
      const permissions = channel.permissionsFor(botMember);

      if (
        !permissions?.has(PermissionFlagsBits.ViewChannel) ||
        !permissions?.has(PermissionFlagsBits.SendMessages)
      ) {
        return interaction.reply({
          content: "O bot não pode enviar mensagens nesse canal.",
          flags: MessageFlags.Ephemeral
        });
      }

      data.logChannelId = channelId;
      data.lastError = null;

      await saveDatabase();

      return interaction.update({
        components: [createPanel(data)]
      });
    }

  } catch (error) {
    console.error("Erro no painel:", error);

    data.lastError = error.message;

    await saveDatabase();

    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({
        components: [createPanel(data)]
      }).catch(() => {});
    } else {
      await interaction.reply({
        content: `Erro: ${error.message}`,
        flags: MessageFlags.Ephemeral
      }).catch(() => {});
    }
  }
});

// ==================================================
// PROTEGER CANAIS NOVOS
// ==================================================

client.on(Events.ChannelCreate, async channel => {
  if (!channel.guild) return;

  const data = getGuildData(channel.guild.id);

  if (!data.enabled) return;

  try {
    await protectChannel(channel.guild, channel, data);

  } catch (error) {
    data.lastError = error.message;

    await saveDatabase();

    console.error("Erro protegendo novo canal:", error);
  }
});

// ==================================================
// MONITORAR NOVOS CONVITES
// ==================================================

client.on(Events.InviteCreate, async invite => {
  const guild = invite.guild;

  if (!guild) return;

  const data = getGuildData(guild.id);

  if (!data.enabled) return;

  // Não revoga convites criados pelo próprio bot.
  if (invite.inviter?.id === client.user.id) return;

  let member = null;

  if (invite.inviter?.id) {
    member = await guild.members
      .fetch(invite.inviter.id)
      .catch(() => null);
  }

  const authorized = Boolean(
    member &&
    data.authorizedRoleIds.some(roleId =>
      member.roles.cache.has(roleId)
    )
  );

  if (!authorized) {
    try {
      await invite.delete(
        "ZYPhor Anti-Invite: convite não autorizado"
      );

      await sendLog(
        guild,
        "CONVITE NÃO AUTORIZADO",
        [
          `<:perfil:1540557352602705990> **Usuário:** ${member ? `<@${member.id}>` : "Não identificado"}`,
          `**ID:** ${invite.inviter?.id || "Desconhecido"}`,
          `<:linkexterno:1539124690709385330> **Código:** \`${invite.code}\``,
          `<:apagado:1539124689077665894> **Resultado:** Convite revogado.`
        ].join("\n")
      );

    } catch (error) {
      console.error("Erro revogando convite:", error);

      await sendLog(
        guild,
        "FALHA AO REVOGAR CONVITE",
        [
          `**Código:** ${invite.code}`,
          `**Erro:** ${error.message}`
        ].join("\n")
      );
    }

    return;
  }

  await sendLog(
    guild,
    "CONVITE AUTORIZADO",
    [
      `<:perfil:1540557352602705990> **Usuário:** <@${member.id}>`,
      `<:linkexterno:1539124690709385330> **Código:** \`${invite.code}\``,
      "<:verde:1540096479501357137> **Resultado:** Criação autorizada."
    ].join("\n")
  );
});

// ==================================================
// INICIALIZAÇÃO
// ==================================================

client.once(Events.ClientReady, async readyClient => {
  console.log("======================================");
  console.log("ZYPhor Anti-Invite iniciado!");
  console.log(`Bot: ${readyClient.user.tag}`);
  console.log("Versão: 2.1.0");
  console.log("======================================");

  for (const guild of readyClient.guilds.cache.values()) {
    const data = getGuildData(guild.id);

    if (!data.enabled) continue;

    try {
      await applyProtection(guild, data);

      console.log(
        `Proteção carregada: ${guild.name}`
      );

    } catch (error) {
      data.lastError = error.message;

      await saveDatabase();

      console.error(
        `Erro em ${guild.name}:`,
        error.message
      );
    }
  }
});

// ==================================================
// TRATAMENTO DE ERROS
// ==================================================

client.on(Events.Error, error => {
  console.error("Erro do Discord:", error);
});

process.on("unhandledRejection", error => {
  console.error("Promise rejeitada:", error);
});

// ==================================================
// LOGIN
// ==================================================

client.login(TOKEN);
