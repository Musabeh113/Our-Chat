/* Who may do what in a group.

   The server decides (supabase/migrations/20261227130000_group_managers.sql). This reads the same row of the group and gives the
   same answer, so that the screen and the call do not offer what would be refused. A change to a rule goes to both.

     admins    who manages beside the owner
     rules     {type: friends|class|lecture|meeting, join: members|ask|closed, write: all|admins, speak: all|stage}
     speakers  who has the floor while speak = stage
     muted     {a member: until when, or null until it is lifted}

   A person is the name that is in g.members: a user name, or "Guest 3". A group without rules is as it always was. */
function grpRules(g){var r=(g&&g.rules)||{};return{type:r.type||'friends',join:r.join||'members',write:r.write||'all',speak:r.speak||'all'}}
function grpIn(list,n){return Array.isArray(list)&&list.indexOf(n)>=0}
function grpAdmin(g,n){return !!(g&&n&&(g.owner===n||(grpIn(g.admins,n)&&grpIn(g.members,n))))}
/* 0: not silenced. Otherwise until when, and Infinity until somebody lifts it */
function grpSilentUntil(g,n){
  if(!g||!n||!g.muted||!Object.prototype.hasOwnProperty.call(g.muted,n)||grpAdmin(g,n))return 0;
  if(g.muted[n]===null)return Infinity;
  var t=Date.parse(g.muted[n]);return t>Date.now()?t:0;
}
function grpCan(g,n){
  var r=grpRules(g),adm=grpAdmin(g,n),till=grpSilentUntil(g,n);
  return{
    own:!!(g&&n&&g.owner===n),                                     // makes managers, deletes the group
    manage:adm,                                                    // rules, the door, silencing, the floor
    silent:till,
    write:adm||(!till&&r.write!=='admins'),
    speak:adm||(!till&&(r.speak!=='stage'||grpIn(g&&g.speakers,n))),
    add:adm||r.join==='members',                                   // brings friends in
    ring:adm||(!till&&r.write!=='admins'&&r.speak!=='stage')       // starts a call that rings everybody
  };
}
/* What I may do to somebody else here. Nobody silences or takes out the owner, and a manager not another manager. */
function grpMay(g,mine,n){
  var other=!!(g&&n&&n!==mine&&n!==g.owner),own=!!(g&&mine&&g.owner===mine);
  return{silence:other&&grpAdmin(g,mine)&&!grpAdmin(g,n),remove:other&&(own||(grpAdmin(g,mine)&&!grpAdmin(g,n))),promote:other&&own&&!/^Guest \d+$/.test(n)};
}
