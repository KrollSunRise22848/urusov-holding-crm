export const statuses = {active:'В работе',completed:'Выполнен',pending:'На проверке',approved:'Подтверждён',rejected:'Отклонён'};
export function canTransition(from,to,reviewer,owner){return (owner && ((from==='active'&&to==='completed') || (['completed','rejected'].includes(from)&&to==='pending'))) || (reviewer&&from==='pending'&&['approved','rejected'].includes(to));}
export function escapeHtml(value=''){return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
export const money = n => new Intl.NumberFormat('ru-RU').format(Number(n)||0)+' ₽';
export function seed(){
 const records=[];const add=(kind,data,status='active',creator='demo')=>{const r={id:crypto.randomUUID(),kind,data,status,creator,created_at:new Date().toISOString()};records.push(r);return r;};
 ['Arseniy_Urusov','Mark_Urusov','Alex_Morozov','Daniil_Volkov','Max_Belov','Nikita_Sokolov'].forEach((name,i)=>add('member',{title:name,rank:['Глава семьи','Заместитель','Старший состав','Участник','Участник','Новичок'][i],discord:['sunrise','mark.ur','alex.m','dan.vol','max.b','nik.s'][i],gameId:String(1200+i),note:'Демонстрационный участник'}));
 const c1=add('contract',{title:'Поставка материалов',category:'Логистика',difficulty:'Средний',target:'120 единиц',reward:180000,description:'Собрать и доставить материалы. Приложить скриншот результата. Пример внутреннего задания семьи, условия можно изменить.'});
 const c2=add('contract',{title:'Рабочая смена',category:'Совместная работа',difficulty:'Лёгкий',target:'10 рейсов',reward:95000,description:'Завершить рабочую смену и приложить скриншот прогресса. Демонстрационные условия.'});
 add('contract',{title:'Заказ для компании',category:'Производство',difficulty:'Сложный',target:'1 заказ',reward:250000,description:'Выполнить согласованный заказ. Сроки и условия уточнить у руководства. Демонстрационное задание.'});
 add('report',{title:c1.data.title,contractId:c1.id,player:'Mark_Urusov',note:'Материалы доставлены. Демонстрационный отчёт без вложений.',files:[]},'pending','example-mark');
 add('report',{title:c2.data.title,contractId:c2.id,player:'Arseniy_Urusov',note:'Смена начата',files:[]},'active');
 add('news',{title:'Добро пожаловать в семейный штаб',description:'Контракты, состав и отчёты теперь в одном месте. Возьмите задание, отметьте выполнение и отправьте скриншоты на проверку.',tag:'Объявление'});
 add('news',{title:'Собираем сильную команду',description:'Открыт набор в семью. Оставьте заявку и расскажите о себе. Это пример новости — руководство может заменить её.',tag:'Набор'});
 add('treasury',{title:'Взнос в развитие семьи',amount:450000,player:'Arseniy_Urusov'});
 add('treasury',{title:'Премии за совместную работу',amount:-75000,player:'Mark_Urusov'});
 add('application',{title:'Ivan_Petrov',discord:'ivan.p',description:'Хочу вступить в семью. Играю по вечерам, готов выполнять контракты.'},'pending','example-ivan');
 add('rule',{title:'Устав URUSOV HOLDING',description:'01. Уважение\nУважайте участников семьи и соблюдайте правила проекта Россия Онлайн.\n\n02. Совместная работа\nБерите посильные задания и предупреждайте, если не успеваете выполнить их.\n\n03. Отчётность\nК каждому отчёту прикладывайте читаемые скриншоты результата. Решение принимает глава или заместитель.\n\n04. Казна\nВсе взносы и выплаты фиксируются в журнале казны.\n\nЭто образец устава. Глава семьи может изменить его.'});
 return records;
}
